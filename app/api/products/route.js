import { NextResponse } from 'next/server';
import { CONFIG } from '@/lib/config';
import { promoActive } from '@/lib/logic';
import { listSoldOut } from '@/lib/server/orders';

export const dynamic = 'force-dynamic';

export async function GET() {
  const now = Date.now();
  const soldOut = await listSoldOut();

  let phase = 'active';
  if (now < Date.parse(CONFIG.promo.start)) phase = 'upcoming';
  else if (!promoActive(now)) phase = 'ended';

  return NextResponse.json({
    products: CONFIG.products.map((p) => ({ ...p, soldOut: !!soldOut[p.code] })),
    promo: {
      name: CONFIG.promo.name,
      targets: CONFIG.promo.targets,
      phase,
      endLabel: new Date(CONFIG.promo.end).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short',
      }),
    },
    pickupDates: CONFIG.pickupDates,
    slots: CONFIG.slots,
    maxPerOrder: CONFIG.maxPerOrder,
  });
}
