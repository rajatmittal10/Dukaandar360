import { Prisma, type Attendance, type Employee } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import type {
  AdvanceInput,
  AttendanceDTO,
  AttendanceInput,
  DayAttendanceRow,
  EmployeeDetailDTO,
  EmployeeDTO,
  EmployeeInput,
  PaySalaryInput,
  SalarySummary,
  StaffLoginDTO,
  StaffLoginInput,
} from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { advancesToDeduct, computeSalary } from './salary';
import { dateOnly, daysOfMonth, hhmmIST, instantAt, isoOf, monthOf, todayIST, weekdayOf } from './staff.dates';

type Tx = Prisma.TransactionClient;
interface Auth {
  userId: string;
  shopId: string;
}

// ── Mapping ──

function toEmployeeDTO(e: Employee): EmployeeDTO {
  return {
    id: e.id,
    name: e.name,
    phone: e.phone,
    jobTitle: e.jobTitle,
    monthlySalary: e.monthlySalary,
    dailyHours: e.dailyHours.toNumber(),
    weeklyOff: e.weeklyOff,
    joinedOn: isoOf(e.joinedOn),
    isActive: e.isActive,
  };
}

function toAttendanceDTO(a: Attendance): AttendanceDTO {
  const hours = a.checkIn && a.checkOut ? Math.round(((a.checkOut.getTime() - a.checkIn.getTime()) / 3_600_000) * 10) / 10 : null;
  return {
    date: isoOf(a.date),
    status: a.status,
    checkIn: a.checkIn ? hhmmIST(a.checkIn) : null,
    checkOut: a.checkOut ? hhmmIST(a.checkOut) : null,
    hours,
    note: a.note,
  };
}

async function findEmployee(db: Tx | typeof prisma, shopId: string, id: string) {
  const e = await db.employee.findFirst({ where: { id, shopId } });
  if (!e) throw notFound('Staff member not found');
  return e;
}

// ── Staff ──

export async function listEmployees(shopId: string, includeInactive = false): Promise<EmployeeDTO[]> {
  const rows = await prisma.employee.findMany({
    where: { shopId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
  });
  return rows.map(toEmployeeDTO);
}

export async function createEmployee(auth: Auth, input: EmployeeInput): Promise<EmployeeDTO> {
  const e = await prisma.employee.create({
    data: {
      shopId: auth.shopId,
      name: input.name,
      phone: input.phone || null,
      jobTitle: input.jobTitle || null,
      monthlySalary: input.monthlySalary,
      dailyHours: new Prisma.Decimal(input.dailyHours),
      weeklyOff: input.weeklyOff,
      joinedOn: dateOnly(input.joinedOn),
    },
  });
  return toEmployeeDTO(e);
}

export async function updateEmployee(auth: Auth, id: string, input: Partial<EmployeeInput> & { isActive?: boolean }) {
  await findEmployee(prisma, auth.shopId, id);
  // Someone who has left must not keep using the app: their login is turned off too.
  if (input.isActive === false) await setLoginActive(auth, id, false, true);
  const e = await prisma.employee.update({
    where: { id },
    data: {
      name: input.name,
      ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
      ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
      monthlySalary: input.monthlySalary,
      ...(input.dailyHours !== undefined ? { dailyHours: new Prisma.Decimal(input.dailyHours) } : {}),
      ...(input.weeklyOff !== undefined ? { weeklyOff: input.weeklyOff } : {}),
      ...(input.joinedOn ? { joinedOn: dateOnly(input.joinedOn) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
  // Keep the login's name the same as the staff member's (shown in the menu after login).
  if (input.name) await prisma.user.updateMany({ where: { shopId: auth.shopId, employeeId: id }, data: { name: input.name } });
  return toEmployeeDTO(e);
}

// ── App login for a staff member ──
// Only the owner reaches these (the staff router is owner-only), and only STAFF
// logins of the owner's own shop are ever touched: the owner's own account is not.

const loginSelect = { id: true, email: true, isActive: true, createdAt: true } as const;

function toLoginDTO(u: { email: string; isActive: boolean; createdAt: Date }): StaffLoginDTO {
  return { email: u.email, isActive: u.isActive, createdAt: u.createdAt.toISOString() };
}

function findLogin(shopId: string, employeeId: string) {
  return prisma.user.findFirst({ where: { shopId, employeeId, role: 'STAFF' }, select: loginSelect });
}

/** Logs the person out everywhere: used when a login is turned off or its password is changed. */
async function endSessions(tx: Tx, userId: string) {
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), rotatedAt: null } });
}

export async function createLogin(auth: Auth, employeeId: string, input: StaffLoginInput): Promise<StaffLoginDTO> {
  const e = await findEmployee(prisma, auth.shopId, employeeId);
  if (!e.isActive) throw badRequest('This person has left, so they cannot be given a login');
  if (await findLogin(auth.shopId, employeeId)) throw conflict('This staff member already has a login');
  if (await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
    throw conflict('An account with this email already exists');
  }

  const passwordHash = await hash(input.password);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { shopId: auth.shopId, employeeId, name: e.name, email: input.email, passwordHash, role: 'STAFF' },
        select: loginSelect,
      });
      await writeAudit(tx, {
        shopId: auth.shopId,
        userId: auth.userId,
        action: 'staff.login.create',
        entity: 'User',
        entityId: u.id,
        data: { employeeId, email: input.email },
      });
      return u;
    });
    return toLoginDTO(user);
  } catch (err) {
    // Two requests at the same moment with the same email: the database's unique rule catches it.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict('An account with this email already exists');
    }
    throw err;
  }
}

export async function resetLoginPassword(auth: Auth, employeeId: string, password: string): Promise<void> {
  const login = await findLogin(auth.shopId, employeeId);
  if (!login) throw notFound('This staff member has no login');
  const passwordHash = await hash(password);
  await prisma.$transaction(async (tx) => {
    // sessionsResetAt: access tokens issued before now stop working at once (see requireAuth).
    await tx.user.update({ where: { id: login.id }, data: { passwordHash, sessionsResetAt: new Date() } });
    await endSessions(tx, login.id); // the old password's sessions end; log in again with the new one
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'staff.login.password', entity: 'User', entityId: login.id });
  });
}

/** Turns a staff login off or on. `quiet` = do nothing if there is no login (used when someone leaves). */
export async function setLoginActive(auth: Auth, employeeId: string, isActive: boolean, quiet = false): Promise<StaffLoginDTO | null> {
  const login = await findLogin(auth.shopId, employeeId);
  if (!login) {
    if (quiet) return null;
    throw notFound('This staff member has no login');
  }
  if (isActive) {
    const e = await findEmployee(prisma, auth.shopId, employeeId);
    if (!e.isActive) throw badRequest('This person has left, so they cannot be given a login');
  }
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id: login.id }, data: { isActive }, select: loginSelect });
    if (!isActive) await endSessions(tx, login.id);
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: isActive ? 'staff.login.on' : 'staff.login.off',
      entity: 'User',
      entityId: login.id,
    });
    return u;
  });
  return toLoginDTO(user);
}

// ── Attendance ──

/** Everyone working on a given day, with their mark (or none yet). */
export async function dayAttendance(shopId: string, date: string): Promise<DayAttendanceRow[]> {
  const employees = await prisma.employee.findMany({
    where: { shopId, isActive: true, joinedOn: { lte: dateOnly(date) } },
    orderBy: { name: 'asc' },
  });
  const marks = await prisma.attendance.findMany({ where: { shopId, date: dateOnly(date) } });
  const byEmployee = new Map(marks.map((m) => [m.employeeId, m]));
  const weekday = weekdayOf(date);
  return employees.map((e) => {
    const a = byEmployee.get(e.id);
    return { employee: toEmployeeDTO(e), attendance: a ? toAttendanceDTO(a) : null, isWeeklyOff: e.weeklyOff === weekday };
  });
}

export async function markAttendance(auth: Auth, employeeId: string, input: AttendanceInput): Promise<AttendanceDTO> {
  const e = await findEmployee(prisma, auth.shopId, employeeId);
  if (input.date > todayIST()) throw badRequest('Attendance cannot be marked for a future day');
  if (input.date < isoOf(e.joinedOn)) throw badRequest(`${e.name} joined on ${isoOf(e.joinedOn)}`);

  // Absent means no times; otherwise keep the times given (or the ones already saved).
  const absent = input.status === 'ABSENT';
  const checkIn = absent ? null : input.checkIn === undefined ? undefined : input.checkIn ? instantAt(input.date, input.checkIn) : null;
  const checkOut = absent ? null : input.checkOut === undefined ? undefined : input.checkOut ? instantAt(input.date, input.checkOut) : null;
  if (checkIn && checkOut && checkOut <= checkIn) throw badRequest('Check-out must be after check-in');

  const where = { employeeId_date: { employeeId, date: dateOnly(input.date) } };
  const existing = await prisma.attendance.findUnique({ where });
  const finalIn = checkIn === undefined ? existing?.checkIn ?? null : checkIn;
  const finalOut = checkOut === undefined ? existing?.checkOut ?? null : checkOut;
  if (finalIn && finalOut && finalOut <= finalIn) throw badRequest('Check-out must be after check-in');

  const a = await prisma.attendance.upsert({
    where,
    create: {
      shopId: auth.shopId,
      employeeId,
      date: dateOnly(input.date),
      status: input.status,
      checkIn: finalIn,
      checkOut: finalOut,
      note: input.note || null,
      markedById: auth.userId,
    },
    update: { status: input.status, checkIn: finalIn, checkOut: finalOut, note: input.note ?? existing?.note ?? null, markedById: auth.userId },
  });
  return toAttendanceDTO(a);
}

// ── Salary ──

async function summaryFor(db: Tx | typeof prisma, e: Employee, month: string): Promise<SalarySummary> {
  const days = daysOfMonth(month);
  const [marks, payment, outstanding] = await Promise.all([
    db.attendance.findMany({ where: { employeeId: e.id, date: { gte: dateOnly(days[0]!), lte: dateOnly(days[days.length - 1]!) } } }),
    db.salaryPayment.findUnique({ where: { employeeId_month: { employeeId: e.id, month } } }),
    db.salaryAdvance.findMany({
      where: { employeeId: e.id, salaryPaymentId: null, date: { lte: dateOnly(days[days.length - 1]!) } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  const live = computeSalary({
    employeeId: e.id,
    month,
    monthlySalary: e.monthlySalary,
    dailyHours: e.dailyHours.toNumber(),
    weeklyOff: e.weeklyOff,
    joinedOn: isoOf(e.joinedOn),
    today: todayIST(),
    attendance: marks.map((m) => {
      const d = toAttendanceDTO(m);
      return { date: d.date, status: d.status, hours: d.hours };
    }),
    outstandingAdvances: outstanding.map((a) => ({ id: a.id, amount: a.amount })),
  });

  if (!payment) return { ...live, paid: null };
  // Once paid, show the amounts exactly as they were paid.
  return {
    ...live,
    gross: payment.gross,
    advances: payment.advancesDeducted,
    net: payment.netPaid,
    absentDays: payment.absentDays.toNumber(),
    paid: { id: payment.id, paidAt: payment.paidAt.toISOString(), mode: payment.mode, netPaid: payment.netPaid },
  };
}

/** Everyone's salary for a month, paid or pending. */
export async function salaryList(shopId: string, month: string) {
  const lastDay = daysOfMonth(month).at(-1)!;
  const employees = await prisma.employee.findMany({
    where: {
      shopId,
      joinedOn: { lte: dateOnly(lastDay) },
      OR: [{ isActive: true }, { payments: { some: { month } } }],
    },
    orderBy: { name: 'asc' },
  });
  const rows = await Promise.all(employees.map(async (e) => ({ employee: toEmployeeDTO(e), salary: await summaryFor(prisma, e, month) })));
  return rows;
}

export async function employeeDetail(shopId: string, id: string, month: string): Promise<EmployeeDetailDTO> {
  const e = await findEmployee(prisma, shopId, id);
  const days = daysOfMonth(month);
  const [marks, advances, payments, salary, login] = await Promise.all([
    prisma.attendance.findMany({
      where: { employeeId: id, date: { gte: dateOnly(days[0]!), lte: dateOnly(days[days.length - 1]!) } },
      orderBy: { date: 'asc' },
    }),
    prisma.salaryAdvance.findMany({ where: { employeeId: id }, orderBy: { date: 'desc' }, take: 30 }),
    prisma.salaryPayment.findMany({ where: { employeeId: id }, orderBy: { month: 'desc' }, take: 24 }),
    summaryFor(prisma, e, month),
    findLogin(shopId, id),
  ]);
  return {
    employee: toEmployeeDTO(e),
    login: login ? toLoginDTO(login) : null,
    month,
    days: marks.map((m) => ({ ...toAttendanceDTO(m), isWeeklyOff: e.weeklyOff === weekdayOf(isoOf(m.date)) })),
    salary,
    advances: advances.map((a) => ({
      id: a.id,
      amount: a.amount,
      date: isoOf(a.date),
      mode: a.mode,
      note: a.note,
      deducted: a.salaryPaymentId !== null,
    })),
    payments: payments.map((p) => ({ id: p.id, month: p.month, netPaid: p.netPaid, paidAt: p.paidAt.toISOString(), mode: p.mode })),
  };
}

/** Money given ahead of salary. Recorded as a Finance expense straight away (cash left the drawer today). */
export async function giveAdvance(auth: Auth, employeeId: string, input: AdvanceInput) {
  if (input.date > todayIST()) throw badRequest('Date cannot be in the future');
  return prisma.$transaction(async (tx) => {
    const e = await findEmployee(tx, auth.shopId, employeeId);
    const a = await tx.salaryAdvance.create({
      data: { shopId: auth.shopId, employeeId, amount: input.amount, date: dateOnly(input.date), mode: input.mode, note: input.note || null, createdById: auth.userId },
    });
    await tx.expense.create({
      data: {
        shopId: auth.shopId,
        category: 'Salary',
        amount: input.amount,
        date: new Date(`${input.date}T00:00:00+05:30`),
        paymentMode: input.mode,
        note: `Advance to ${e.name}`,
        refType: 'payroll-advance',
        refId: a.id,
        createdById: auth.userId,
      },
    });
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'staff.advance', entity: 'Employee', entityId: employeeId, data: { amount: input.amount } });
    return { id: a.id };
  });
}

/** Undo an advance that has not been deducted from a salary yet. */
export async function deleteAdvance(auth: Auth, advanceId: string) {
  await prisma.$transaction(async (tx) => {
    const a = await tx.salaryAdvance.findFirst({ where: { id: advanceId, shopId: auth.shopId } });
    if (!a) throw notFound('Advance not found');
    if (a.salaryPaymentId) throw badRequest('This advance was already deducted from a salary. Undo that salary payment first.');
    await tx.expense.deleteMany({ where: { shopId: auth.shopId, refType: 'payroll-advance', refId: a.id } });
    await tx.salaryAdvance.delete({ where: { id: a.id } });
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'staff.advance.delete', entity: 'Employee', entityId: a.employeeId, data: { amount: a.amount } });
  });
}

/**
 * Pay a month's salary. In one transaction: freeze the numbers, mark the
 * deducted advances, and record the net amount as a "Salary" expense in Finance.
 */
export async function paySalary(auth: Auth, employeeId: string, input: PaySalaryInput) {
  if (input.month > monthOf(todayIST())) throw badRequest('You cannot pay salary for a future month');
  return prisma.$transaction(async (tx) => {
    const e = await findEmployee(tx, auth.shopId, employeeId);
    if (await tx.salaryPayment.findUnique({ where: { employeeId_month: { employeeId, month: input.month } } })) {
      throw conflict(`${e.name}'s salary for this month is already paid`);
    }
    const s = await summaryFor(tx, e, input.month);
    if (s.eligibleDays === 0) throw badRequest(`${e.name} had not joined yet in that month`);

    const outstanding = await tx.salaryAdvance.findMany({
      where: { employeeId, salaryPaymentId: null, date: { lte: dateOnly(daysOfMonth(input.month).at(-1)!) } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    const deductIds = advancesToDeduct(outstanding.map((a) => ({ id: a.id, amount: a.amount })), s.gross);

    const payment = await tx.salaryPayment.create({
      data: {
        shopId: auth.shopId,
        employeeId,
        month: input.month,
        monthlySalary: e.monthlySalary,
        payableDays: new Prisma.Decimal(s.eligibleDays - s.absentDays),
        absentDays: new Prisma.Decimal(s.absentDays),
        gross: s.gross,
        advancesDeducted: s.advances,
        netPaid: s.net,
        mode: input.mode,
        note: input.note || null,
        createdById: auth.userId,
      },
    });
    if (deductIds.length) {
      await tx.salaryAdvance.updateMany({ where: { id: { in: deductIds } }, data: { salaryPaymentId: payment.id } });
    }
    // Advances were already counted as expenses when given; only the rest is new money out.
    if (s.net > 0) {
      await tx.expense.create({
        data: {
          shopId: auth.shopId,
          category: 'Salary',
          amount: s.net,
          date: new Date(),
          paymentMode: input.mode,
          note: `${e.name}, salary ${input.month}`,
          refType: 'payroll',
          refId: payment.id,
          createdById: auth.userId,
        },
      });
    }
    await writeAudit(tx, {
      shopId: auth.shopId,
      userId: auth.userId,
      action: 'staff.salary.pay',
      entity: 'Employee',
      entityId: employeeId,
      data: { month: input.month, gross: s.gross, advances: s.advances, net: s.net },
    });
    return { id: payment.id, net: s.net };
  });
}

/** Undo a salary payment entered by mistake: removes the expense and frees the advances again. */
export async function undoSalary(auth: Auth, paymentId: string) {
  await prisma.$transaction(async (tx) => {
    const p = await tx.salaryPayment.findFirst({ where: { id: paymentId, shopId: auth.shopId } });
    if (!p) throw notFound('Salary payment not found');
    await tx.expense.deleteMany({ where: { shopId: auth.shopId, refType: 'payroll', refId: p.id } });
    await tx.salaryAdvance.updateMany({ where: { salaryPaymentId: p.id }, data: { salaryPaymentId: null } });
    await tx.salaryPayment.delete({ where: { id: p.id } });
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'staff.salary.undo', entity: 'Employee', entityId: p.employeeId, data: { month: p.month, net: p.netPaid } });
  });
}
