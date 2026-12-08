import {
  Utensils, Car, Home, ShoppingBag, Coffee, Gamepad2,
  HeartPulse, BookOpen, Gift, MoreHorizontal, Banknote,
  Award, Briefcase, Users, PlusCircle, Tag, Wallet,
} from 'lucide-react'

const ICON_MAP = {
  utensils: Utensils,
  car: Car,
  home: Home,
  'shopping-bag': ShoppingBag,
  coffee: Coffee,
  'gamepad-2': Gamepad2,
  'heart-pulse': HeartPulse,
  'book-open': BookOpen,
  gift: Gift,
  'more-horizontal': MoreHorizontal,
  banknote: Banknote,
  award: Award,
  briefcase: Briefcase,
  users: Users,
  'plus-circle': PlusCircle,
  wallet: Wallet,
  tag: Tag,
}

export function CategoryIcon({ name, className = 'w-5 h-5' }) {
  const IconComponent = ICON_MAP[name] || Tag
  return <IconComponent className={className} />
}