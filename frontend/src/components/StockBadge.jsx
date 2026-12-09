import { Badge } from './ui.jsx';

export default function StockBadge({ medicine: m }) {
  if (m.isExpired) return <Badge tone="red">Expired</Badge>;
  if (m.stockStatus === 'OUT_OF_STOCK') return <Badge tone="red">Out of stock</Badge>;
  if (m.stockStatus === 'LOW_STOCK') return <Badge tone="amber">Low stock · {m.stock}</Badge>;
  return <Badge tone="green">In stock · {m.stock}</Badge>;
}
