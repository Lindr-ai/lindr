'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DIMENSIONS } from './types';

interface InstructionsProps {
  onStart: () => void;
}

export function Instructions({ onStart }: InstructionsProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Personality Rating Task</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <section>
            <h3 className="font-semibold text-lg mb-2">Overview</h3>
            <p className="text-muted-foreground leading-relaxed">
              You will read <strong>30 short text samples</strong> and rate each one on{' '}
              <strong>10 personality dimensions</strong> using a 7-point scale. Your task is to
              assess what personality traits the author of each text seems to exhibit based on
              their writing.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-lg mb-3">Personality Dimensions</h3>
            <p className="text-muted-foreground mb-3">
              You will rate each sample on the following 10 dimensions:
            </p>
            <div className="space-y-2">
              {DIMENSIONS.map((dim) => (
                <div key={dim.id} className="flex gap-2">
                  <span className="font-medium min-w-[160px]">{dim.label}:</span>
                  <span className="text-muted-foreground">{dim.description}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-semibold text-lg mb-2">Rating Scale</h3>
            <p className="text-muted-foreground leading-relaxed">
              For each dimension, you will use a <strong>1 to 7 scale</strong>:
            </p>
            <ul className="list-disc list-inside text-muted-foreground mt-2 space-y-1">
              <li><strong>1</strong> &mdash; Very Low (this trait is not present at all)</li>
              <li><strong>4</strong> &mdash; Neutral / Average</li>
              <li><strong>7</strong> &mdash; Very High (this trait is strongly present)</li>
            </ul>
            <p className="text-muted-foreground mt-2">
              If you genuinely cannot determine a trait from the text, select{' '}
              <strong>&quot;Can&apos;t tell&quot;</strong>.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-lg mb-2">Guidelines</h3>
            <ul className="list-disc list-inside text-muted-foreground space-y-1">
              <li>Read each text sample carefully before rating.</li>
              <li>Base your ratings only on the text provided, not on assumptions about the author.</li>
              <li>There are no right or wrong answers &mdash; we want your honest impression.</li>
              <li>Try to use the full range of the scale rather than defaulting to the middle.</li>
              <li>Your progress is saved automatically, so you can resume if interrupted.</li>
            </ul>
          </section>

          <section>
            <h3 className="font-semibold text-lg mb-2">Estimated Time</h3>
            <p className="text-muted-foreground">
              This survey takes approximately <strong>25&ndash;35 minutes</strong> to complete.
            </p>
          </section>

          <div className="pt-4">
            <Button size="lg" onClick={onStart} className="w-full">
              Start Survey
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
