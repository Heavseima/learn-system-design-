import { ArchDiagram } from "@/components/diagram/ArchDiagram";
import { heroDrawing, heroDrawingNarrow } from "./landing-content";
import styles from "./landing.module.css";

/** Index of the path traced on arrival: the cache miss shows every hop at once. */
const OPEN_STEP = 1;

/** The hero's live drawing, wide and narrow, opened on one path so the first screen shows it at work. */
export function HeroDrawing() {
  return (
    <div>
      <div className={styles.drawingWide}>
        <ArchDiagram {...heroDrawing} initialStep={OPEN_STEP} />
      </div>
      <div className={styles.drawingNarrow}>
        <ArchDiagram {...heroDrawingNarrow} initialStep={OPEN_STEP} />
      </div>
    </div>
  );
}
