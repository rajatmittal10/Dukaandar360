import type { Shop } from '@prisma/client';
import type { ShopSettingsDTO, ShopSettingsInput } from '@ims/shared';
import { prisma } from '../../lib/prisma';
import { notFound } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';

export function toShopDTO(s: Shop): ShopSettingsDTO {
  return {
    id: s.id,
    name: s.name,
    businessType: s.businessType,
    address: s.address,
    phone: s.phone,
    gstin: s.gstin,
    state: s.state,
    upiId: s.upiId,
  };
}

export async function getShop(shopId: string): Promise<ShopSettingsDTO> {
  const s = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!s) throw notFound('Shop not found');
  return toShopDTO(s);
}

export async function updateShop(auth: { userId: string; shopId: string }, input: ShopSettingsInput) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.shop.update({
      where: { id: auth.shopId },
      data: {
        name: input.name,
        address: input.address || null,
        phone: input.phone || null,
        gstin: input.gstin || null,
        state: input.state || null,
        upiId: input.upiId || null,
      },
    });
    await writeAudit(tx, { shopId: auth.shopId, userId: auth.userId, action: 'shop.update', entity: 'Shop', entityId: s.id });
    return toShopDTO(s);
  });
}
