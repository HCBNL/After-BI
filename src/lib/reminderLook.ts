/**
 * How each kind of reminder looks, so they tell themselves apart at a glance:
 * one icon and one colour per kind, kept the same wherever a reminder shows
 * (the Reminders page, the bell, the home screen). The order's own journey
 * reads in sequence: signature (violet), delivery note (orange), invoice
 * (amber), overdue money (red).
 */
import {
  AlarmClock,
  HandCoins,
  ClipboardPen,
  FilePen,
  Gauge,
  ListTodo,
  PackageMinus,
  PackageX,
  ReceiptText,
  SlidersHorizontal,
  TrendingDown,
  Truck,
  Undo2,
  UserRoundX,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';
import type { ReminderKey } from './reminders';

export interface ReminderLook {
  icon: LucideIcon;
  /** The kind's colour: the icon, and a light wash of it behind. */
  color: string;
  /** What kind of reminder, in a word or two. */
  label: string;
}

export const REMINDER_LOOK: Record<ReminderKey, ReminderLook> = {
  'approval-waiting': { icon: ClipboardPen, color: '#7C3AED', label: 'Approval' },
  'order-unfulfilled': { icon: Truck, color: '#EA580C', label: 'Delivery note' },
  'order-uninvoiced': { icon: ReceiptText, color: '#D97706', label: 'Invoice' },
  'invoice-overdue': { icon: AlarmClock, color: '#DC2626', label: 'Overdue' },
  'credit-tight': { icon: Gauge, color: '#E11D48', label: 'Credit limit' },
  'credit-unapplied': { icon: WalletCards, color: '#16A34A', label: 'Credit' },
  'adjustment-waiting': { icon: SlidersHorizontal, color: '#4F46E5', label: 'Stock adjustment' },
  'stock-out': { icon: PackageX, color: '#B91C1C', label: 'Out of stock' },
  'stock-low': { icon: PackageMinus, color: '#CA8A04', label: 'Low stock' },
  'return-waiting': { icon: Undo2, color: '#0D9488', label: 'Return' },
  'draft-idle': { icon: FilePen, color: '#64748B', label: 'Draft' },
  'account-dormant': { icon: UserRoundX, color: '#475569', label: 'Quiet account' },
  'sellout-quiet': { icon: TrendingDown, color: '#0891B2', label: 'Sell-out' },
  'task-due': { icon: ListTodo, color: '#2563EB', label: 'Task' },
  'bill-due': { icon: HandCoins, color: '#9333EA', label: 'Supplier bill' },
};
