import { Icon, btn } from './ui.tsx'

interface DidYouMeanProps {
  guess: string
  onYes: () => void
  onNo: () => void
}

/** "Did you mean: …?" after two unclear voice inputs in a row. Answer by voice (yes / no) or the buttons. */
export default function DidYouMean({ guess, onYes, onNo }: DidYouMeanProps) {
  return (
    <div role="group" aria-labelledby="did-you-mean" className="flex w-full flex-col gap-3 rounded-xl bg-warning-container p-4 text-on-warning-container">
      <p id="did-you-mean" className="flex items-start gap-2 text-body-md">
        <Icon name="help" size={18} className="mt-0.5" />
        <span>
          Did you mean: <span className="text-title-md">“{guess}”</span>?
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onYes} className={`${btn.primary} min-h-10`}>
          <Icon name="check" size={18} />
          Yes, send it
        </button>
        <button type="button" onClick={onNo} className={`${btn.outline} min-h-10`}>
          <Icon name="close" size={18} />
          No
        </button>
      </div>
    </div>
  )
}
