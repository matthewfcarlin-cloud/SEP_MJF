import { copy } from '@/copy'
import type { PlanModel } from '@/store/use-plan'

/** Who the plan is from, in one line: "From Dana Ruiz, PT", "From your PT", or RECO's own. */
export function planFrom(plan: PlanModel, ptName: string | undefined): string {
  if (plan.kind === 'guided') return copy.plan.generated
  const author = plan.plan?.author
  if (author?.kind === 'pt') return copy.plan.fromName(author.name)
  return ptName ? copy.plan.fromName(ptName) : copy.plan.fromYourPt
}
