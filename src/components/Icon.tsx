import {
  BarChart3,
  Boxes,
  Building2,
  Calculator,
  Code2,
  FolderKanban,
  KanbanSquare,
  Layers,
  Network,
  Radio,
  ShieldCheck,
  ShoppingCart,
  Wallet,
  type LucideProps,
} from "lucide-react";
import type { Service } from "@/data/services";
import type { Product } from "@/data/products";

const ICONS = {
  radio: Radio,
  network: Network,
  code: Code2,
  layers: Layers,
  shield: ShieldCheck,
  kanban: KanbanSquare,
  building: Building2,
  calculator: Calculator,
  cart: ShoppingCart,
  boxes: Boxes,
  wallet: Wallet,
  folder: FolderKanban,
  chart: BarChart3,
} as const;

export type IconName = Service["icon"] | Product["icon"];

export function Icon({ name, ...props }: { name: IconName } & LucideProps) {
  const Cmp = ICONS[name];
  return <Cmp aria-hidden="true" {...props} />;
}
