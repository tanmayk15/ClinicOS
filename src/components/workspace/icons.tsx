import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  FileText,
  LayoutGrid,
  LogOut,
  Plus,
  ReceiptText,
  Search,
  Stethoscope,
  UserPlus,
  Users,
  Wallet,
  X,
  type LucideProps,
} from "lucide-react";

const defaultStroke = 1.85;

export function OverviewIcon(props: LucideProps) {
  return <LayoutGrid size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function PatientsIcon(props: LucideProps) {
  return <Users size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function CalendarIcon(props: LucideProps) {
  return <CalendarDays size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function StethoscopeIcon(props: LucideProps) {
  return <Stethoscope size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function BillingIcon(props: LucideProps) {
  return <ReceiptText size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function DocumentsIcon(props: LucideProps) {
  return <FileText size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function ClockIcon(props: LucideProps) {
  return <Clock size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function CreditCardIcon(props: LucideProps) {
  return <CreditCard size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function TeamIcon(props: LucideProps) {
  return <UserPlus size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function BuildingIcon(props: LucideProps) {
  return <Building2 size={15} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function CheckIcon(props: LucideProps) {
  return <Check size={14} strokeWidth={2.2} aria-hidden="true" {...props} />;
}

export function AlertIcon(props: LucideProps) {
  return <AlertCircle size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function LogoutIcon(props: LucideProps) {
  return <LogOut size={14} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function SearchIcon(props: LucideProps) {
  return <Search size={15} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function PlusIcon(props: LucideProps) {
  return <Plus size={15} strokeWidth={2.2} aria-hidden="true" {...props} />;
}

export function CloseIcon(props: LucideProps) {
  return <X size={14} strokeWidth={2} aria-hidden="true" {...props} />;
}

export function ArrowRightIcon(props: LucideProps) {
  return <ArrowRight size={14} strokeWidth={2} aria-hidden="true" {...props} />;
}

export function PulseIcon(props: LucideProps) {
  return <Activity size={16} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function WalletIcon(props: LucideProps) {
  return <Wallet size={15} strokeWidth={defaultStroke} aria-hidden="true" {...props} />;
}

export function ChevronDownIcon(props: LucideProps) {
  return <ChevronDown size={14} strokeWidth={2} aria-hidden="true" {...props} />;
}

export function NavIcon({ name }: { name: string }) {
  switch (name) {
    case "patients":
      return <PatientsIcon />;
    case "appointments":
      return <CalendarIcon />;
    case "consultations":
      return <StethoscopeIcon />;
    case "billing":
      return <BillingIcon />;
    case "documents":
      return <DocumentsIcon />;
    case "attendance":
      return <ClockIcon />;
    case "subscription":
      return <CreditCardIcon />;
    case "team":
      return <TeamIcon />;
    default:
      return <OverviewIcon />;
  }
}
