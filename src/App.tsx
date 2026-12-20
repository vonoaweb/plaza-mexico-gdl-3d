import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Footprints,
  Globe,
  Info,
  Layers,
  MapPin,
  Moon,
  Navigation,
  PawPrint,
  Phone,
  Play,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  Store,
  Sun,
  Sunrise,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_MAP,
  CategoryId,
  ENTRANCES,
  FEATURED_STORES,
  FloorLevel,
  formatFloorLabel,
  MallEvent,
  STORES,
  StoreItem,
  ZONES,
  ZoneMeta,
} from './data/plazaData';
import { ComputedRoute, computeWayfindingRoute } from './data/wayfinding';
import {
  CameraMode,
  FloorFilter,
  PlazaSceneEngine,
  ProjectedMarker,
  TimeOfDay,
} from './scene/PlazaSceneEngine';
import { PlazaLogo } from './components/PlazaLogo';
import { InfoModals, ModalTab } from './components/InfoModals';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PlazaSceneEngine | null>(null);
  const markersLayerRef = useRef<HTMLDivElement | null>(null);
  const markerDomMapRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const catScrollRef = useRef<HTMLDivElement | null>(null);

  // 3D Scene Controls
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('all');
  const [roofOpen, setRoofOpen] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [walkFloor, setWalkFloor] = useState<FloorLevel>(0);
  const [showPins, setShowPins] = useState<boolean>(true);
  const showPinsRef = useRef<boolean>(true);

  // Directory & Interactive State
  const [activeCategory, setActiveCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHighlightIdx, setSearchHighlightIdx] = useState(0);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalTab>(null);

  // Selected Store, Hover Tooltip & Wayfinding Route
  const [selectedStore, setSelectedStore] = useState<StoreItem | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ store: StoreItem; x: number; y: number } | null>(null);
  const [originEntrance, setOriginEntrance] = useState<string>(ENTRANCES[0].id);
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: STORES.length };
    for (const s of STORES) {
      counts[s.category] = (counts[s.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STORES.filter((s) => {
      if (activeCategory !== 'all' && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.local.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        CATEGORY_MAP[s.category].label.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FEATURED_STORES.slice(0, 6);
    return STORES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.local.toLowerCase().includes(q) ||
        CATEGORY_MAP[s.category].label.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [searchQuery]);

  const handleSelectStore = useCallback((store: StoreItem | null) => {
    setSelectedStore(store);
    setActiveRoute(null);
    setHoverInfo(null);
    engineRef.current?.setWayfindingRoute(null);
    if (store) {
      setSearchOpen(false);
      // Close Directory drawer on standard desktop/laptop widths so 3D plaza stays uncluttered
      if (window.innerWidth < 1520) {
        setDirectoryOpen(false);
      }
      setCameraMode('orbit');
      engineRef.current?.focusStore(store);
      if (store.floor === -1) {
        setFloorFilter('sotano');
        setRoofOpen(true);
      } else if (store.floor === 0) {
        if (store.anchor) {
          setFloorFilter('all');
          setRoofOpen(false);
        } else {
          setFloorFilter('pb');
          setRoofOpen(true);
        }
      } else if (store.floor === 1) {
        setFloorFilter('pa');
        setRoofOpen(true);
      }
    } else {
      engineRef.current?.focusStore(null);
    }
  }, []);

  const handleSelectStoreRef = useRef(handleSelectStore);
  handleSelectStoreRef.current = handleSelectStore;

  const handleProjectMarkers = useCallback((markers: ProjectedMarker[]) => {
    const layer = markersLayerRef.current;
    if (!layer) return;

    const map = markerDomMapRef.current;
    if (!showPinsRef.current) {
      map.forEach((btn) => {
        btn.style.display = 'none';
      });
      return;
    }

    const seenIds = new Set<string>();
    for (const m of markers) {
      seenIds.add(m.id);
      let btn = map.get(m.id);
      if (!btn) {
        btn = document.createElement('button');
        btn.className = 'spatial-pin';
        btn.dataset.markerId = m.id;
        btn.innerHTML = `<span class="spatial-pin-dot"></span><span class="spatial-pin-text"><span class="spatial-pin-title"></span><span class="spatial-pin-sub"></span></span>`;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const sid = btn!.dataset.storeId;
          const mid = btn!.dataset.markerId;
          if (sid) {
            const found = STORES.find((st) => st.id === sid);
            if (found) handleSelectStoreRef.current(found);
          } else if (mid === 'lm-esc-sub') {
            setFloorFilter('pb');
            setRoofOpen(true);
            engineRef.current?.setFloorFilter('pb', false);
            engineRef.current?.flyToCoords([12, 18, 16], [4, 1.5, -3]);
          } else if (mid === 'lm-parking-sub') {
            engineRef.current?.flyToCoords([-18, 16, 14], [-31, -3.5, -8]);
          } else {
            setFloorFilter('pb');
            setRoofOpen(true);
            engineRef.current?.setFloorFilter('pb', false);
            engineRef.current?.flyToCoords([12, 18, 16], [4, 1.5, -3]);
          }
        });
        layer.appendChild(btn);
        map.set(m.id, btn);
      }

      btn.dataset.storeId = m.storeId ?? '';
      if (!m.visible) {
        btn.style.display = 'none';
        continue;
      }
      btn.style.display = 'flex';
      btn.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -100%)`;
      btn.classList.toggle('selected', m.isSelected);

      const dot = btn.querySelector('.spatial-pin-dot') as HTMLElement;
      const title = btn.querySelector('.spatial-pin-title') as HTMLElement;
      const sub = btn.querySelector('.spatial-pin-sub') as HTMLElement;
      if (dot) dot.style.background = m.color;
      if (title && title.textContent !== m.label) title.textContent = m.label;
      if (sub && sub.textContent !== (m.sublabel ?? '')) sub.textContent = m.sublabel ?? '';
    }

    map.forEach((btn, id) => {
      if (!seenIds.has(id)) {
        btn.remove();
        map.delete(id);
      }
    });
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new PlazaSceneEngine(el, {
      onSelectStore: (store) => {
        setSelectedStore(store);
        setActiveRoute(null);
        setHoverInfo(null);
        engine.setWayfindingRoute(null);
        if (store) {
          if (window.innerWidth < 1520) setDirectoryOpen(false);
          if (store.floor === -1) {
            setFloorFilter('sotano');
            setRoofOpen(true);
          } else if (store.floor === 0) {
            if (store.anchor) {
              setFloorFilter('all');
              setRoofOpen(false);
            } else {
              setFloorFilter('pb');
              setRoofOpen(true);
            }
          } else if (store.floor === 1) {
            setFloorFilter('pa');
            setRoofOpen(true);
          }
        }
      },
      onHoverStore: (store, x, y) => {
        setHoverInfo(store ? { store, x, y } : null);
      },
      onProjectMarkers: handleProjectMarkers,
      onFloorSync: (filter, isRoofOpen) => {
        setFloorFilter(filter);
        setRoofOpen(isRoofOpen);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
      markerDomMapRef.current.forEach((btn) => btn.remove());
      markerDomMapRef.current.clear();
    };
  }, [handleProjectMarkers]);

  const handleTimeChange = (mode: TimeOfDay) => {
    setTimeOfDay(mode);
    engineRef.current?.setTimeOfDay(mode);
  };

  const handleFloorChange = (filter: FloorFilter) => {
    setHoverInfo(null);
    setFloorFilter(filter);
    setRoofOpen(filter !== 'all');
    engineRef.current?.setFloorFilter(filter);
  };

  const handleToggleRoof = () => {
    setHoverInfo(null);
    const next = !roofOpen;
    setRoofOpen(next);
    engineRef.current?.setRoofOpen(next);
  };

  const handleCameraMode = (mode: CameraMode) => {
    setHoverInfo(null);
    setCameraMode(mode);
    if (mode === 'walk') {
      const targetWalkFloor: FloorLevel = floorFilter === 'sotano' ? -1 : floorFilter === 'pa' ? 1 : 0;
      setWalkFloor(targetWalkFloor);
    }
    engineRef.current?.setCameraMode(mode);
  };

  const handleWalkFloorSelect = (fl: FloorLevel) => {
    setWalkFloor(fl);
    engineRef.current?.setWalkFloor(fl);
  };

  const handleResetView = () => {
    setHoverInfo(null);
    setCameraMode('orbit');
    setFloorFilter('all');
    setRoofOpen(false);
    setActiveCategory('all');
    setSearchQuery('');
    setActiveRoute(null);
    setSelectedStore(null);
    catScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    engineRef.current?.setWayfindingRoute(null);
    engineRef.current?.resetView();
  };

  const handleTogglePins = () => {
    const next = !showPins;
    setShowPins(next);
    showPinsRef.current = next;
  };

  const handleCategoryClick = (catId: CategoryId) => {
    setHoverInfo(null);
    setActiveCategory(catId);
    engineRef.current?.setActiveCategory(catId);
    if (catId !== 'all') {
      setRoofOpen(true);
      engineRef.current?.setRoofOpen(true);
    }
  };

  const scrollCategories = (dir: -1 | 1) => {
    catScrollRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  const handleZoneClick = (zone: ZoneMeta) => {
    setHoverInfo(null);
    setCameraMode('orbit');
    setZonesOpen(false);
    if (zone.id === 'D') {
      setFloorFilter('sotano');
      setRoofOpen(true);
      engineRef.current?.setFloorFilter('sotano', false);
    } else if (zone.id === 'D33') {
      setFloorFilter('pa');
      setRoofOpen(true);
      engineRef.current?.setFloorFilter('pa', false);
    } else if (zone.id === 'B' || zone.id === 'C') {
      setFloorFilter('pb');
      setRoofOpen(true);
      engineRef.current?.setFloorFilter('pb', false);
    } else {
      setFloorFilter('all');
      setRoofOpen(false);
      engineRef.current?.setFloorFilter('all', false);
    }
    engineRef.current?.flyToCoords(zone.cameraPos, zone.focusPos);
  };

  const handleTraceRoute = () => {
    if (!selectedStore) return;
    const computed = computeWayfindingRoute(originEntrance, selectedStore);
    setActiveRoute(computed);
    setCameraMode('orbit');
    setRoofOpen(true);
    const hasUnderground = computed.points.some(([, y]) => y < -1);
    if (hasUnderground || selectedStore.floor === -1) {
      setFloorFilter('sotano');
    } else if (selectedStore.floor === 0 && !computed.changesFloor) {
      setFloorFilter('pb');
    } else {
      setFloorFilter('pa');
    }
    engineRef.current?.setWayfindingRoute(computed);
  };

  const handleClearRoute = () => {
    setActiveRoute(null);
    engineRef.current?.setWayfindingRoute(null);
  };

  const handleFlyToEvent = (ev: MallEvent) => {
    setCameraMode('orbit');
    if (ev.id === 'estrenos-cinepolis') {
      setFloorFilter('sotano');
      setRoofOpen(true);
      engineRef.current?.setFloorFilter('sotano', false);
    } else {
      setFloorFilter('pb');
      setRoofOpen(true);
      engineRef.current?.setFloorFilter('pb', false);
    }
    engineRef.current?.flyToCoords(ev.cameraPos, ev.focusPos);
  };

  const isNight = timeOfDay === 'night';
  const allCat = CATEGORIES[0];
  const scrollCats = CATEGORIES.slice(1);

  return (
    <div className={`app-root ${isNight ? 'theme-night' : ''}`}>
      {/* Fullscreen Three.js 3D Interactive Mall Canvas */}
      <div ref={mountRef} className="canvas-mount" />

      {/* 60fps Projected Spatial 3D Landmark Pins */}
      <div ref={markersLayerRef} className="markers-layer" />

      {/* Hover Tooltip over 3D Storefront */}
      {hoverInfo && !selectedStore && (
        <div
          className="hover-tooltip"
          style={{ left: hoverInfo.x, top: hoverInfo.y }}
        >
          <div className="hover-tooltip-title">{hoverInfo.store.name}</div>
          <div className="hover-tooltip-meta">
            Local {hoverInfo.store.local} · {formatFloorLabel(hoverInfo.store.floor)} · Clic para explorar
          </div>
        </div>
      )}

      {/* ==================== TOP FLOATING HEADER & CATEGORY STRIP ==================== */}
      <header className="hud-top">
        <div className="hud-navbar">
          <button className="brand-btn" onClick={handleResetView} title="Volver a vista general">
            <PlazaLogo dark={isNight} />
          </button>

          <div className="live-status-pill" title="Horario general de Plaza México Guadalajara">
            <span className="live-dot" />
            <span>Abierto · 8:00 am – 9:30 pm</span>
          </div>

          {/* Global Instant Store Search */}
          <div className="search-wrap">
            <div className="search-input-box">
              <Search size={15} style={{ opacity: 0.6, flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchHighlightIdx(0);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (!searchOpen) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSearchHighlightIdx((i) => Math.min(searchSuggestions.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSearchHighlightIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && searchSuggestions.length > 0) {
                    e.preventDefault();
                    const pick = searchSuggestions[searchHighlightIdx] ?? searchSuggestions[0];
                    if (pick) handleSelectStore(pick);
                  } else if (e.key === 'Escape') {
                    setSearchOpen(false);
                  }
                }}
                placeholder="Buscar tienda, local (ej. Cinépolis, B-14, café)..."
                aria-label="Buscar tienda o local en Plaza México"
              />
              {searchQuery && (
                <button
                  className="icon-clear-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {searchOpen && (
              <div className="search-dropdown">
                {searchSuggestions.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: '12.5px', color: 'var(--ink-muted)' }}>
                    No encontramos coincidencias para “{searchQuery}”.
                  </div>
                ) : (
                  searchSuggestions.map((st, idx) => (
                    <button
                      key={st.id}
                      className={`search-result-row ${idx === searchHighlightIdx ? 'highlighted' : ''}`}
                      onMouseEnter={() => setSearchHighlightIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectStore(st);
                      }}
                    >
                      <div className="search-res-left">
                        <span
                          className="cat-dot"
                          style={{ background: CATEGORY_MAP[st.category].color }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="search-res-name">{st.name}</div>
                          <div className="search-res-sub">
                            {CATEGORY_MAP[st.category].shortLabel} · {formatFloorLabel(st.floor)}
                          </div>
                        </div>
                      </div>
                      <span className="local-chip">{st.local}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <nav className="nav-actions" aria-label="Navegación Plaza México">
            <button
              className={`nav-pill ${directoryOpen ? 'active' : 'primary'}`}
              onClick={() => setDirectoryOpen((v) => !v)}
            >
              <Store size={15} />
              <span className="hide-sm">Directorio</span>
              <span className="nav-badge">{STORES.length}</span>
            </button>
            <button className="nav-pill" onClick={() => setActiveModal('events')}>
              <Calendar size={15} />
              <span className="hide-sm">Eventos</span>
            </button>
            <button className="nav-pill" onClick={() => setActiveModal('petfriendly')}>
              <PawPrint size={15} />
              <span className="hide-sm">Pet Friendly</span>
            </button>
            <button className="nav-pill" onClick={() => setActiveModal('contact')}>
              <Info size={15} />
              <span className="hide-sm">Contacto</span>
            </button>
          </nav>
        </div>

        {/* Category Filter Bar: Pinned "Todas" + Scroll Chevrons for effortless navigation! */}
        <div className="category-bar-wrap" role="tablist" aria-label="Categorías comerciales">
          <button
            role="tab"
            aria-selected={activeCategory === 'all'}
            className={`cat-pill ${activeCategory === 'all' ? 'active' : ''}`}
            onClick={() => handleCategoryClick('all')}
          >
            <span className="cat-dot" style={{ background: allCat.color }} />
            <span>{allCat.shortLabel}</span>
            <span className="cat-count">{categoryCounts.all}</span>
          </button>

          <button
            className="category-scroll-btn"
            onClick={() => scrollCategories(-1)}
            aria-label="Desplazar categorías a la izquierda"
          >
            <ChevronLeft size={15} />
          </button>

          <div ref={catScrollRef} className="category-strip">
            {scrollCats.map((cat) => (
              <button
                key={cat.id}
                role="tab"
                aria-selected={activeCategory === cat.id}
                className={`cat-pill ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => handleCategoryClick(cat.id)}
              >
                <span className="cat-dot" style={{ background: cat.color }} />
                <span>{cat.shortLabel}</span>
                <span className="cat-count">{categoryCounts[cat.id] ?? 0}</span>
              </button>
            ))}
          </div>

          <button
            className="category-scroll-btn"
            onClick={() => scrollCategories(1)}
            aria-label="Desplazar categorías a la derecha"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </header>

      {/* ==================== LEFT ZONE QUICK-JUMP RAIL ==================== */}
      {!selectedStore && (
        <aside className="zone-rail" aria-label="Zonas de Plaza México">
          {!zonesOpen ? (
            <button
              className="zone-rail-toggle"
              onClick={() => setZonesOpen(true)}
              title="Explorar por zonas de Plaza México"
            >
              <Building2 size={15} className="icon-green" />
              <span>Zonas A–H</span>
            </button>
          ) : (
            <div className="zone-rail-card">
              <div className="zone-rail-header">
                <span>Zonas de la Plaza</span>
                <button
                  className="icon-clear-btn"
                  onClick={() => setZonesOpen(false)}
                  aria-label="Contraer zonas"
                >
                  <X size={13} />
                </button>
              </div>
              <div className="zone-list">
                {ZONES.map((z) => (
                  <button
                    key={z.id}
                    className="zone-btn"
                    onClick={() => handleZoneClick(z)}
                  >
                    <span className="zone-letter" style={{ background: z.color }}>
                      {z.id}
                    </span>
                    <span className="zone-btn-text">
                      <span className="zone-btn-title">{z.shortTitle}</span>
                      <span className="zone-btn-sub">{z.floorLabel}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}

      {/* ==================== STORE INSPECTOR & 3D WAYFINDING CARD ==================== */}
      {selectedStore && (
        <section className="store-card" aria-label="Detalle del local">
          <div className="store-card-header">
            <div>
              <div className="store-badges">
                <span
                  className="store-cat-badge"
                  style={{ background: CATEGORY_MAP[selectedStore.category].color }}
                >
                  {CATEGORY_MAP[selectedStore.category].shortLabel}
                </span>
                <span className="store-floor-badge">
                  Local {selectedStore.local} · {formatFloorLabel(selectedStore.floor)}
                </span>
                {selectedStore.open24h && <span className="badge-24h">24 HORAS</span>}
              </div>
              <h2 className="store-card-title">{selectedStore.name}</h2>
            </div>
            <button
              className="icon-btn-close"
              onClick={() => handleSelectStore(null)}
              aria-label="Cerrar detalle"
            >
              <X size={16} />
            </button>
          </div>

          <p className="store-card-desc">{selectedStore.description}</p>

          <div className="store-meta-list">
            <div className="store-meta-row">
              <MapPin size={14} className="icon-green" />
              <span>
                Zona {selectedStore.zone} · Local <strong>{selectedStore.local}</strong> (
                {formatFloorLabel(selectedStore.floor)})
              </span>
            </div>
            {selectedStore.hours && (
              <div className="store-meta-row">
                <Sparkles size={14} className="icon-green" />
                <span>{selectedStore.hours}</span>
              </div>
            )}
            {selectedStore.phone && (
              <div className="store-meta-row">
                <Phone size={14} className="icon-green" />
                <span className="phone-inline-group">
                  {selectedStore.phone.split('/').map((rawNum, idx) => {
                    const clean = rawNum.trim();
                    const digits = clean.replace(/[^+\d]/g, '');
                    return (
                      <React.Fragment key={clean}>
                        {idx > 0 && <span style={{ opacity: 0.45 }}>·</span>}
                        <a href={`tel:${digits}`}>{clean}</a>
                      </React.Fragment>
                    );
                  })}
                </span>
              </div>
            )}
            {selectedStore.whatsapp && (
              <div className="store-meta-row">
                <Phone size={14} className="icon-green" />
                <span>WhatsApp: {selectedStore.whatsapp}</span>
              </div>
            )}
            {selectedStore.website && (
              <div className="store-meta-row">
                <Globe size={14} className="icon-green" />
                <a href={selectedStore.website} target="_blank" rel="noreferrer">
                  {selectedStore.website.replace(/^https?:\/\//, '')}
                </a>
              </div>
            )}
          </div>

          {/* 3D Corridor Route Finder */}
          <div className="wayfinding-box">
            <div className="wayfinding-label">
              <Route size={14} className="icon-green" />
              <span>Ruta 3D paso a paso desde:</span>
            </div>
            <div className="wayfinding-controls">
              <select
                className="wayfinding-select"
                value={originEntrance}
                onChange={(e) => setOriginEntrance(e.target.value)}
                aria-label="Seleccionar acceso de inicio"
              >
                {ENTRANCES.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.shortName}
                  </option>
                ))}
              </select>
              <button className="btn-route" onClick={handleTraceRoute}>
                <Navigation size={14} />
                Trazar ruta
              </button>
            </div>

            {activeRoute && activeRoute.destination.id === selectedStore.id && (
              <div className="route-summary">
                <div className="route-stats">
                  <span>
                    {activeRoute.distanceMeters} m · ~{activeRoute.walkMinutes} min a pie
                  </span>
                  <button className="btn-ghost-sm" onClick={handleClearRoute}>
                    Limpiar
                  </button>
                </div>
                <ol className="route-steps">
                  {activeRoute.steps.map((step, i) => (
                    <li key={i}>
                      <span className="step-bullet">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== RIGHT SLIDE-OVER DIRECTORY DRAWER ==================== */}
      {directoryOpen && (
        <aside className="directory-drawer" aria-label="Directorio completo de tiendas">
          <div className="drawer-header">
            <div>
              <h2>Directorio Oficial ({filteredStores.length})</h2>
              <div className="drawer-subtitle">
                {CATEGORY_MAP[activeCategory].label} · Clic para volar al local en 3D
              </div>
            </div>
            <button
              className="icon-btn-close"
              onClick={() => setDirectoryOpen(false)}
              aria-label="Cerrar directorio"
            >
              <X size={16} />
            </button>
          </div>

          {/* Quick In-Drawer Filter Input */}
          <div className="drawer-search-bar">
            <div className="search-input-box">
              <Search size={14} style={{ opacity: 0.6, flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar locales en el directorio..."
                aria-label="Filtrar locales en el directorio"
              />
              {searchQuery && (
                <button
                  className="icon-clear-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar filtro"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="drawer-featured-strip">
            <div className="drawer-section-label">Marcas Ancla & Destacados</div>
            <div className="featured-chips">
              {FEATURED_STORES.map((st) => (
                <button
                  key={st.id}
                  className="featured-chip"
                  onClick={() => handleSelectStore(st)}
                >
                  <span
                    className="cat-dot"
                    style={{ background: CATEGORY_MAP[st.category].color }}
                  />
                  {st.name}
                </button>
              ))}
            </div>
          </div>

          <div className="drawer-list">
            {filteredStores.map((st) => (
              <button
                key={st.id}
                className={`store-list-item ${selectedStore?.id === st.id ? 'selected' : ''}`}
                onClick={() => handleSelectStore(st)}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="store-list-name">{st.name}</div>
                  <div className="store-list-desc">{st.description}</div>
                </div>
                <div className="store-list-right">
                  <span className="local-chip">{st.local}</span>
                  <span className="floor-mini">{formatFloorLabel(st.floor, true)}</span>
                </div>
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* ==================== WALK MODE HELPER BANNER (WITH FLOOR TELEPORT) ==================== */}
      {cameraMode === 'walk' && (
        <div className="walk-banner">
          <Footprints size={16} style={{ color: '#4ADE80' }} />
          <span>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> o flechas · arrastra para mirar
          </span>
          <div className="walk-floor-pills" aria-label="Nivel de caminata">
            <button
              className={`walk-floor-btn ${walkFloor === -1 ? 'active' : ''}`}
              onClick={() => handleWalkFloorSelect(-1)}
            >
              Sótano
            </button>
            <button
              className={`walk-floor-btn ${walkFloor === 0 ? 'active' : ''}`}
              onClick={() => handleWalkFloorSelect(0)}
            >
              P. Baja
            </button>
            <button
              className={`walk-floor-btn ${walkFloor === 1 ? 'active' : ''}`}
              onClick={() => handleWalkFloorSelect(1)}
            >
              P. Alta
            </button>
          </div>
          <button className="btn-accent-sm" onClick={() => handleCameraMode('orbit')}>
            Salir
          </button>
        </div>
      )}

      {/* ==================== BOTTOM FLOATING ARCHITECTURAL CONTROL DOCK ==================== */}
      <div className="hud-dock-wrap">
        <div className="hud-dock" role="toolbar" aria-label="Controles de maqueta 3D">
          {/* Floor Cutaway Controls */}
          <div className="dock-group" aria-label="Niveles">
            <button
              className={`dock-btn ${floorFilter === 'all' ? 'active' : ''}`}
              onClick={() => handleFloorChange('all')}
              title="Ver edificio completo"
            >
              <Building2 size={14} />
              <span>Completo</span>
            </button>
            <button
              className={`dock-btn ${floorFilter === 'sotano' ? 'active' : ''}`}
              onClick={() => handleFloorChange('sotano')}
              title="Ver Nivel Subterráneo (Cinépolis y Estacionamiento)"
            >
              <Layers size={14} />
              <span>Sótano · Cine</span>
            </button>
            <button
              className={`dock-btn ${floorFilter === 'pb' ? 'active' : ''}`}
              onClick={() => handleFloorChange('pb')}
              title="Corte arquitectónico Planta Baja"
            >
              <Layers size={14} />
              <span>Planta Baja</span>
            </button>
            <button
              className={`dock-btn ${floorFilter === 'pa' ? 'active' : ''}`}
              onClick={() => handleFloorChange('pa')}
              title="Ver Planta Alta y Galería D33"
            >
              <Layers size={14} />
              <span>Planta Alta</span>
            </button>
            <button
              className={`dock-btn ${roofOpen && floorFilter === 'all' ? 'active' : ''}`}
              onClick={handleToggleRoof}
              title="Abrir o cerrar tragaluz y techo"
            >
              <span>{roofOpen ? 'Techo Abierto' : 'Abrir Techo'}</span>
            </button>
          </div>

          <div className="dock-divider" />

          {/* Guadalajara Lighting Moods */}
          <div className="dock-group" aria-label="Iluminación">
            <button
              className={`dock-btn ${timeOfDay === 'day' ? 'active' : ''}`}
              onClick={() => handleTimeChange('day')}
              title="Luz de día Guadalajara"
            >
              <Sun size={14} />
              <span>Día</span>
            </button>
            <button
              className={`dock-btn ${timeOfDay === 'sunset' ? 'active' : ''}`}
              onClick={() => handleTimeChange('sunset')}
              title="Atardecer dorado GDL"
            >
              <Sunrise size={14} />
              <span>Atardecer</span>
            </button>
            <button
              className={`dock-btn ${timeOfDay === 'night' ? 'active' : ''}`}
              onClick={() => handleTimeChange('night')}
              title="Iluminación nocturna"
            >
              <Moon size={14} />
              <span>Noche</span>
            </button>
          </div>

          <div className="dock-divider" />

          {/* Camera Modes & Utilities */}
          <div className="dock-group" aria-label="Modos de cámara">
            <button
              className={`dock-btn ${cameraMode === 'orbit' ? 'active' : ''}`}
              onClick={() => handleCameraMode('orbit')}
              title="Órbita libre 3D"
            >
              <Compass size={14} />
              <span>Órbita</span>
            </button>
            <button
              className={`dock-btn ${cameraMode === 'tour' ? 'active' : ''}`}
              onClick={() => handleCameraMode('tour')}
              title="Recorrido cinematográfico automático"
            >
              <Play size={14} />
              <span>Tour 3D</span>
            </button>
            <button
              className={`dock-btn ${cameraMode === 'walk' ? 'active' : ''}`}
              onClick={() => handleCameraMode('walk')}
              title="Caminar en primera persona"
            >
              <Footprints size={14} />
              <span>Caminar</span>
            </button>
            <button
              className={`dock-btn ${showPins ? 'active' : ''}`}
              onClick={handleTogglePins}
              title={showPins ? 'Ocultar etiquetas flotantes' : 'Mostrar etiquetas flotantes'}
            >
              {showPins ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
            <button
              className="dock-btn"
              onClick={handleResetView}
              title="Restablecer vista inicial y filtros"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Info Modals: Events, Pet Friendly, Contact & Leasing */}
      <InfoModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onFlyToEvent={handleFlyToEvent}
      />
    </div>
  );
}
