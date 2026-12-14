interface CinematicBackgroundProps {
  showParticles?: boolean;
}

/** Subtle neutral surface gradient — zero decorative WebGL particle canvases or neon blobs. */
export default function CinematicBackground({ showParticles: _showParticles }: CinematicBackgroundProps) {
  void _showParticles;
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(45,212,191,0.06),transparent)]" />
    </div>
  );
}
