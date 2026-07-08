import { useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { buildWifiString, type WifiAuth } from "./wifi";
import "./App.css";

const AUTH_OPTIONS: { value: WifiAuth; label: string }[] = [
  { value: "WPA", label: "WPA / WPA2 / WPA3" },
  { value: "WEP", label: "WEP" },
  { value: "nopass", label: "No password" },
];

export default function App() {
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [auth, setAuth] = useState<WifiAuth>("WPA");
  const [hidden, setHidden] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);

  const needsPassword = auth !== "nopass";
  const ready = ssid.trim().length > 0 && (!needsPassword || password.length > 0);

  const wifiString = useMemo(
    () => buildWifiString({ ssid, password, auth, hidden }),
    [ssid, password, auth, hidden],
  );

  const network = ssid.trim() || "Your network";

  return (
    <div className="page">
      <header className="masthead">
        <a className="brand" href="/">
          <span className="brand__mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span className="brand__dots" />
          </span>
          WiFi&nbsp;QR
        </a>
        <p className="masthead__tag">Print a card. Guests point, tap, connected.</p>
      </header>

      <main className="workspace">
        <section className="panel" aria-label="Network details">
          <div className="panel__head">
            <h1 className="panel__title">Your network</h1>
            <p className="panel__sub">
              Nothing leaves this page. The password is turned into a QR code
              right here in your browser.
            </p>
          </div>

          <form className="form" onSubmit={(e) => e.preventDefault()}>
            <label className="field">
              <span className="field__label">Network name (SSID)</span>
              <input
                className="field__input"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                placeholder="e.g. Cieslak Home"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>

            <label className={`field${needsPassword ? "" : " field--disabled"}`}>
              <span className="field__label">Password</span>
              <div className="field__wrap">
                <input
                  className="field__input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsPassword ? "Network password" : "Not required"}
                  disabled={!needsPassword}
                  autoComplete="off"
                  spellCheck={false}
                />
                {needsPassword && password.length > 0 && (
                  <button
                    type="button"
                    className="field__toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                )}
              </div>
            </label>

            <div className="field-row">
              <label className="field">
                <span className="field__label">Security</span>
                <div className="select">
                  <select
                    className="field__input"
                    value={auth}
                    onChange={(e) => setAuth(e.target.value as WifiAuth)}
                  >
                    {AUTH_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <svg className="select__caret" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </label>

              <label className="switch">
                <input
                  type="checkbox"
                  checked={hidden}
                  onChange={(e) => setHidden(e.target.checked)}
                />
                <span className="switch__track" aria-hidden="true">
                  <span className="switch__thumb" />
                </span>
                <span className="switch__label">
                  Hidden network
                  <small>Turn on if the SSID is not broadcast.</small>
                </span>
              </label>
            </div>
          </form>
        </section>

        <section className="preview" aria-label="QR code preview">
          <div className={`card${ready ? " card--ready" : ""}`} ref={cardRef}>
            <div className="card__header">
              <span className="card__eyebrow">Scan to join</span>
              <h2 className="card__network" title={network}>
                {network}
              </h2>
            </div>

            <div className="card__qr">
              {ready ? (
                <QRCodeSVG
                  value={wifiString}
                  size={220}
                  level="M"
                  marginSize={2}
                  bgColor="#ffffff"
                  fgColor="#0d1526"
                />
              ) : (
                <div className="card__placeholder">
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path d="M6 6h14v14H6zM28 6h14v14H28zM6 28h14v14H6z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M28 28h5v5h-5zM37 28h5v5h-5zM28 37h5v5h-5zM37 37h5v5h-5z" fill="currentColor" />
                  </svg>
                  <p>Fill in the network name to generate the code.</p>
                </div>
              )}
            </div>

            <div className="card__footer">
              <span>Point your camera at the code</span>
              {needsPassword && ready && <code className="card__pw">{password}</code>}
            </div>
          </div>

          <div className="preview__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.print()}
              disabled={!ready}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M6 7V3h8v4M6 15H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2M6 12h8v5H6z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              Print card
            </button>
            <p className="preview__hint">
              {ready
                ? "Prints just the card, at a size that scans cleanly."
                : "Enter a network name to enable printing."}
            </p>
          </div>
        </section>
      </main>

      <footer className="footer">
        Generated locally. No network name or password is ever sent anywhere.
      </footer>
    </div>
  );
}
