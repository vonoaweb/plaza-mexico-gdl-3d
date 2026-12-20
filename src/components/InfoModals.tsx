import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Navigation,
  PawPrint,
  Phone,
  Send,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  MALL_EVENTS,
  MallEvent,
  PET_FRIENDLY_RULES,
  PLAZA_INFO,
} from '../data/plazaData';

export type ModalTab = 'events' | 'petfriendly' | 'contact' | null;

interface InfoModalsProps {
  activeModal: ModalTab;
  onClose: () => void;
  onFlyToEvent: (ev: MallEvent) => void;
}

export const InfoModals: React.FC<InfoModalsProps> = ({
  activeModal,
  onClose,
  onFlyToEvent,
}) => {
  const [leasingSent, setLeasingSent] = useState(false);
  const [leasingName, setLeasingName] = useState('');
  const [leasingPhone, setLeasingPhone] = useState('');
  const [leasingBrand, setLeasingBrand] = useState('');

  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, onClose]);

  if (!activeModal) return null;

  const handleLeasingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leasingName.trim() || !leasingBrand.trim()) return;
    setLeasingSent(true);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close-btn" onClick={onClose} aria-label="Cerrar ventana">
          <X size={18} />
        </button>

        {activeModal === 'events' && (
          <div className="modal-body">
            <div className="modal-eyebrow">
              <Sparkles size={14} />
              <span>Comunidad & Tradición en Guadalajara</span>
            </div>
            <h2 id="modal-heading" className="modal-title">Eventos en Plaza México</h2>
            <p className="modal-lead">
              Más que compras: un punto de encuentro vecinal en Monraz y Providencia con tardes de
              lotería familiar, talleres, domingos Pet Friendly y estrenos en Cinépolis.
            </p>

            <div className="events-grid">
              {MALL_EVENTS.map((ev) => (
                <article key={ev.id} className="event-item">
                  <div className="event-item-top">
                    <span className="event-tag">{ev.tag}</span>
                    <span className="event-schedule">
                      <Calendar size={13} />
                      {ev.schedule}
                    </span>
                  </div>
                  <h3>{ev.title}</h3>
                  <p>{ev.description}</p>
                  <div className="event-item-footer">
                    <span className="event-loc">
                      <MapPin size={13} />
                      {ev.location}
                    </span>
                    <button
                      className="btn-accent-sm"
                      onClick={() => {
                        onFlyToEvent(ev);
                        onClose();
                      }}
                    >
                      <Navigation size={13} />
                      Ver en 3D
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {activeModal === 'petfriendly' && (
          <div className="modal-body">
            <div className="modal-eyebrow">
              <PawPrint size={14} />
              <span>Espacio Abierto & Familiar</span>
            </div>
            <h2 id="modal-heading" className="modal-title">Reglamento Oficial Pet Friendly</h2>
            <p className="modal-lead">
              En Plaza México Guadalajara nos encanta recibir a toda tu familia, incluyendo a tus
              mascotas. Sigue estas 7 reglas oficiales de sana convivencia:
            </p>

            <div className="pet-rules-list">
              {PET_FRIENDLY_RULES.map((rule, idx) => (
                <div key={rule.title} className="pet-rule-row">
                  <div className="pet-rule-num">{idx + 1}</div>
                  <div>
                    <h4>{rule.title}</h4>
                    <p>{rule.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeModal === 'contact' && (
          <div className="modal-body">
            <div className="modal-eyebrow">
              <MapPin size={14} />
              <span>Av. México #3300 · Col. Monraz · Guadalajara</span>
            </div>
            <h2 id="modal-heading" className="modal-title">Ubicación, Horarios y Renta de Locales</h2>

            <div className="contact-two-col">
              <div className="contact-info-box">
                <div className="contact-row">
                  <MapPin size={18} className="icon-green" />
                  <div>
                    <strong>Dirección Oficial</strong>
                    <p>{PLAZA_INFO.address}</p>
                    <div className="contact-map-actions">
                      <a href={PLAZA_INFO.mapsUrl} target="_blank" rel="noreferrer" className="btn-outline-sm">
                        Google Maps <ExternalLink size={12} />
                      </a>
                      <a href={PLAZA_INFO.wazeUrl} target="_blank" rel="noreferrer" className="btn-outline-sm">
                        Abrir en Waze <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="contact-row">
                  <Clock size={18} className="icon-green" />
                  <div>
                    <strong>Horarios</strong>
                    <p>{PLAZA_INFO.generalHours}</p>
                    <p className="muted-sm">{PLAZA_INFO.porticoHours}</p>
                    <p className="muted-sm">Chedraui Selecto: 7:00 am – 11:00 pm · Farmacias GDL: 24H</p>
                  </div>
                </div>

                <div className="contact-row">
                  <Phone size={18} className="icon-green" />
                  <div>
                    <strong>Teléfonos de Administración</strong>
                    <div className="phone-links">
                      {PLAZA_INFO.phones.map((ph) => (
                        <a key={ph} href={`tel:${ph.replace(/[^+\d]/g, '')}`}>
                          {ph}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="contact-row">
                  <Mail size={18} className="icon-green" />
                  <div>
                    <strong>Correo y Redes Oficiales</strong>
                    <a href={`mailto:${PLAZA_INFO.email}`} className="email-link">
                      {PLAZA_INFO.email}
                    </a>
                    <div className="social-pills">
                      <a href={PLAZA_INFO.socials.facebook} target="_blank" rel="noreferrer">
                        Facebook
                      </a>
                      <a href={PLAZA_INFO.socials.instagram} target="_blank" rel="noreferrer">
                        Instagram
                      </a>
                      <a href={PLAZA_INFO.socials.tiktok} target="_blank" rel="noreferrer">
                        TikTok
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div className="leasing-box">
                <div className="leasing-head">
                  <Store size={18} className="icon-green" />
                  <h3>¿Te interesa rentar un local?</h3>
                </div>
                <p className="muted-sm">
                  Únete a más de 100 marcas consolidadas junto a Chedraui Selecto y Cinépolis en
                  una de las avenidas con mayor tradición de Guadalajara.
                </p>

                {leasingSent ? (
                  <div className="leasing-success">
                    <CheckCircle2 size={28} className="icon-green" />
                    <strong>¡Solicitud lista para enviar!</strong>
                    <p>
                      Gracias, {leasingName}. Nuestro equipo comercial en{' '}
                      <code>{PLAZA_INFO.email}</code> atiende solicitudes para{' '}
                      <strong>{leasingBrand}</strong>.
                    </p>
                    <a
                      className="btn-primary-full"
                      href={`mailto:${PLAZA_INFO.email}?subject=${encodeURIComponent(
                        `Solicitud de Renta de Local — ${leasingBrand}`
                      )}&body=${encodeURIComponent(
                        `Hola equipo de Plaza México Guadalajara,\n\nMi nombre es ${leasingName}.\nMarca / Giro: ${leasingBrand}\nTeléfono: ${leasingPhone}\n\nMe gustaría recibir información sobre locales disponibles.`
                      )}`}
                    >
                      <Mail size={15} /> Abrir correo prellenado
                    </a>
                    <button
                      className="btn-ghost-sm"
                      onClick={() => {
                        setLeasingSent(false);
                        setLeasingName('');
                        setLeasingBrand('');
                        setLeasingPhone('');
                      }}
                    >
                      Nueva consulta
                    </button>
                  </div>
                ) : (
                  <form className="leasing-form" onSubmit={handleLeasingSubmit}>
                    <label>
                      Nombre completo
                      <input
                        type="text"
                        required
                        placeholder="Ej. Ana Sofía Morales"
                        value={leasingName}
                        onChange={(e) => setLeasingName(e.target.value)}
                      />
                    </label>
                    <label>
                      Marca o giro comercial
                      <input
                        type="text"
                        required
                        placeholder="Ej. Cafetería de especialidad / Boutique"
                        value={leasingBrand}
                        onChange={(e) => setLeasingBrand(e.target.value)}
                      />
                    </label>
                    <label>
                      Teléfono o WhatsApp
                      <input
                        type="tel"
                        placeholder="33 0000 0000"
                        value={leasingPhone}
                        onChange={(e) => setLeasingPhone(e.target.value)}
                      />
                    </label>
                    <button type="submit" className="btn-primary-full">
                      <Send size={15} /> Solicitar información de espacios
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
