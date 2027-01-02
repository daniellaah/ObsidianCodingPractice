import { BadgeCheck, CheckCircle2, Circle, CircleAlert, CircleDashed } from 'lucide-react'
import type { Mastery } from '../mastery'
import type { Translate } from '../strings'

export const masteryLabels = (t: Translate): Record<Mastery, string> => ({
  new: t('Unpracticed', '未练'), weak: t('Weak', '薄弱'), learning: t('Learning', '学习中'),
  familiar: t('Familiar', '熟悉'), mastered: t('Mastered', '已掌握'),
})

const icons = { new: Circle, weak: CircleAlert, learning: CircleDashed, familiar: CheckCircle2, mastered: BadgeCheck }

export function MasteryIcon({ level, labels }: { level: Mastery; labels?: Record<Mastery, string> }) {
  const label = labels?.[level]
  const Icon = icons[level]
  return <span className="cp-mastery-icon" data-level={level} role={label ? 'img' : undefined}
    aria-label={label} title={label}><Icon size={15} aria-hidden="true"/></span>
}
