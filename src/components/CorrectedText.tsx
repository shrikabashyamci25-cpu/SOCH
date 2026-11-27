import { Fragment } from 'react'
import type { CorrectedToken } from '../voice/termCorrection.ts'

interface CorrectedTextProps {
  tokens: CorrectedToken[]
}

/** Renders text with auto-corrected terms underlined (hover/long-press shows what was heard). */
export default function CorrectedText({ tokens }: CorrectedTextProps) {
  return (
    <>
      {tokens.map((t, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {t.original ? (
            <span
              className="underline decoration-indigo-400 decoration-wavy decoration-2 underline-offset-4"
              title={`Heard “${t.original}”`}
            >
              {t.text}
            </span>
          ) : (
            t.text
          )}
        </Fragment>
      ))}
    </>
  )
}
