// React wrapper for the field art API: <FieldArt state={...} />
import { useEffect, useRef } from 'react';
import { createFieldRenderer } from './field.js';

export function FieldArt({ state, pick = 0, className = 'field-art' }) {
  const ref = useRef(null);
  const art = useRef(null);
  useEffect(() => {
    art.current = createFieldRenderer(ref.current);
    art.current.update(state);
    return () => art.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { art.current?.update(state); }, [state]);
  // each new pick number plays the picking of the cobs
  useEffect(() => { if (pick) art.current?.pick(); }, [pick]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
