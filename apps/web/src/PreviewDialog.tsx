import type { BuildingTemplate } from '@homestead/sim';
import { Preview3DLoader } from './View3DLoader';

export function PreviewDialog({
  template,
  month,
  onClose,
}: {
  template: BuildingTemplate;
  month: number;
  onClose: () => void;
}) {
  return (
    <div className="overlay" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="preview-title">
        <h2 id="preview-title">{template.name}</h2>
        <div className="preview3d">
          <Preview3DLoader template={template} month={month} />
        </div>
        <p className="muted">Drag to turn it. Pinch to zoom.</p>
        <button autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
