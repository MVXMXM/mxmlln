/** StyleMatters 2021 folio card — one specimen for /system. */
export function CardDemo() {
  return (
    <div className="folio-card-demo">
      <a
        className="folio-card-demo__link"
        href="https://www.smashingmagazine.com/2024/02/designing-ai-beyond-conversational-interfaces/"
        target="_blank"
        rel="noopener noreferrer"
      >
        <div
          className="folio-card-demo__face"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.15), rgba(0, 0, 0, 0.5)), url(/assets/Abstraction.gif)',
          }}
        >
          <div className="folio-card-demo__content">
            <div
              className="folio-card-demo__badge"
              style={{ backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}
            >
              <div className="folio-card-demo__badge-text">ARTICLE</div>
            </div>
            <div className="folio-card-demo__title">
              When words cannot describe: AI beyond conversational UI
            </div>
          </div>
        </div>
      </a>
    </div>
  );
}
