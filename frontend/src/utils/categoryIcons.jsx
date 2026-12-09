import {
  ForkKnife,
  CarProfile,
  House,
  ShoppingBag,
  Coffee,
  GameController,
  Heartbeat,
  BookOpenText,
  Gift,
  DotsThreeOutline,
  Money,
  Trophy,
  Briefcase,
  UsersThree,
  PlusCircle,
  Wallet,
  Tag,
  ArrowsLeftRight,
} from '@phosphor-icons/react'

const ICON_MAP = {
  utensils: ForkKnife,
  car: CarProfile,
  home: House,
  'shopping-bag': ShoppingBag,
  coffee: Coffee,
  'gamepad-2': GameController,
  'heart-pulse': Heartbeat,
  'book-open': BookOpenText,
  gift: Gift,
  'more-horizontal': DotsThreeOutline,
  banknote: Money,
  award: Trophy,
  briefcase: Briefcase,
  users: UsersThree,
  'plus-circle': PlusCircle,
  wallet: Wallet,
  tag: Tag,
}

export function CategoryIcon({ name, className = 'w-5 h-5', weight = 'duotone' }) {
  const IconComponent = ICON_MAP[name] || Tag
  return <IconComponent className={className} weight={weight} />
}

const SIZE_MAP = {
  sm: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4' },
  md: { box: 'w-9 h-9 rounded-xl', icon: 'w-[18px] h-[18px]' },
  lg: { box: 'w-10 h-10 rounded-xl', icon: 'w-5 h-5' },
}

export function CategoryBadge({ icon, color = '#64748B', size = 'md', isTransfer = false }) {
  const dims = SIZE_MAP[size] || SIZE_MAP.md
  const baseColor = isTransfer ? '#1D4ED8' : color || '#64748B'

  return (
    <div
      className={`${dims.box} flex items-center justify-center shrink-0`}
      style={{
        backgroundColor: `${baseColor}1A`,
        color: baseColor,
      }}
    >
      {isTransfer ? (
        <ArrowsLeftRight className={dims.icon} weight="duotone" />
      ) : (
        <CategoryIcon name={icon} className={dims.icon} weight="duotone" />
      )}
    </div>
  )
}
