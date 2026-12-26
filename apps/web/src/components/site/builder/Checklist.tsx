"use client";

import { Check, ChevronRight } from "lucide-react";

export type Step = { key: string; title: string; hint: string; done: boolean; go: () => void };

/** The few things that make a site ready, in order, each one tap away. The next one to do stands out. */
export function Checklist({ steps, onHide }: { steps: Step[]; onHide: () => void }) {
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done)?.key;
  return (
    <section className="checklist" aria-labelledby="checklist-title">
      <div className="row between">
        <h2 id="checklist-title" className="label-strong">Get your site ready</h2>
        <span className="caption muted num">{doneCount} of {steps.length} done</span>
      </div>
      <div className="checklist-bar" aria-hidden="true"><span style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
      <ol className="checklist-steps">
        {steps.map((s) => (
          <li key={s.key}>
            <button className={`checklist-step ${s.done ? "done" : ""} ${s.key === next ? "next" : ""}`} onClick={s.go} data-testid={`step-${s.key}`}>
              <span className="checklist-mark" aria-hidden="true">{s.done && <Check size={13} strokeWidth={2.4} />}</span>
              <span className="checklist-text">
                <span className="checklist-title">{s.title}<span className="sr-only">{s.done ? ", done" : ""}</span></span>
                {!s.done && <span className="caption muted">{s.hint}</span>}
              </span>
              {!s.done && <ChevronRight size={16} strokeWidth={1.6} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
      <button className="link-btn small" onClick={onHide}>Hide this list</button>
    </section>
  );
}
