// client/src/pages/Routes/MapRouting.tsx

import React, { useState, FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { APIProvider } from '@vis.gl/react-google-maps';
import { FaFlagCheckered, FaMapMarkerAlt, FaRoute } from 'react-icons/fa';
import GoogleMapView from '../../components/MapView/GoogleMapView';
import LocationAutocomplete from '../../components/LocationAutocomplete/LocationAutocomplete';
import Notice from '../../components/ui/Notice';
import { Button, Chip, Field, PageHeader, Panel } from '../../components/ui/primitives';
import { hasGoogleMapsKey } from '../../utils/mapCapability';
import { canPlanRoute, readRoutePlannerPrefill } from './routePlanner';
import './MapRouting.css';

const MAP_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';

type FilterType = 'golf_course' | 'restaurant' | 'gas_station' | 'rest_area';

const FILTERS: Array<{ type: FilterType; label: string }> = [
  { type: 'golf_course', label: '⛳ Golf' },
  { type: 'restaurant', label: '🍔 Food' },
  { type: 'gas_station', label: '⛽ Gas' },
  { type: 'rest_area', label: '💤 Rest' },
];

const MapRouting: React.FC = () => {
  const location = useLocation();
  const [initialState] = useState(() => readRoutePlannerPrefill(location.state));
  const [origin, setOrigin] = useState(initialState.origin);
  const [destination, setDestination] = useState(initialState.destination);
  const [filters, setFilters] = useState<FilterType[]>([]);
  const [submitted, setSubmitted] = useState(initialState.submitted);
  const interactiveMapAvailable = hasGoogleMapsKey(MAP_KEY);

  const toggleFilter = (type: FilterType) => {
    setFilters((prev) =>
      prev.includes(type) ? prev.filter((filter) => filter !== type) : [...prev, type]
    );
  };

  const handleOriginChange = (value: string) => {
    setOrigin(value);
    setSubmitted(false);
  };

  const handleDestinationChange = (value: string) => {
    setDestination(value);
    setSubmitted(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canPlanRoute(origin, destination)) return;
    setSubmitted(true);
  };

  const readyToPlan = canPlanRoute(origin, destination);
  const externalDirectionsUrl = readyToPlan
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin.trim())}&destination=${encodeURIComponent(destination.trim())}`
    : '';

  return (
    <div className="map-routing">
      <PageHeader
        title="Get the group from here to the first tee."
        className="map-routing__header"
      />

      <Panel
        title="Build your route"
        titleId="route-controls-title"
        className="map-routing__controls"
        action={
          <Chip tone={readyToPlan ? 'accent' : 'muted'}>
            {readyToPlan ? 'Ready to route' : 'Add both locations'}
          </Chip>
        }
      >
        <form className="map-routing__form" onSubmit={handleSubmit}>
          <Field
            className="map-routing__field"
            label={<><FaMapMarkerAlt aria-hidden="true" /> Starting point</>}
          >
            {({ id }) => (
              <LocationAutocomplete
                id={id}
                value={origin}
                onChange={handleOriginChange}
                placeholder="Start location"
                inputClassName="ff-input"
                ariaLabel="Route start location"
              />
            )}
          </Field>
          <Field
            className="map-routing__field"
            label={<><FaFlagCheckered aria-hidden="true" /> Course / destination</>}
          >
            {({ id }) => (
              <LocationAutocomplete
                id={id}
                value={destination}
                onChange={handleDestinationChange}
                placeholder="Destination"
                inputClassName="ff-input"
                ariaLabel="Route destination"
              />
            )}
          </Field>
          <Button
            type="submit"
            block
            className="map-routing__submit"
            icon={<FaRoute />}
            disabled={!readyToPlan}
          >
            Plan Route
          </Button>
        </form>

        {interactiveMapAvailable ? (
          <div className="map-routing__poi">
            <span>Show along the route</span>
            <div className="map-routing__filters" aria-label="Route points of interest">
              {FILTERS.map(({ type, label }) => (
                <Button
                  key={type}
                  variant={filters.includes(type) ? 'primary' : 'secondary'}
                  onClick={() => toggleFilter(type)}
                  aria-pressed={filters.includes(type)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <Notice className="map-routing__capability">
            <strong>Interactive map unavailable here.</strong>
            <span>Fairway Finder can still hand the route off to Google Maps.</span>
          </Notice>
        )}
      </Panel>

      <Panel as="div" className="map-routing__map">
        {submitted && interactiveMapAvailable ? (
          // Google's map script loads here, when a route is asked for, not on every page.
          <APIProvider apiKey={MAP_KEY} libraries={['geometry']}>
            <div className="map-overlay">Drag the map to explore your route</div>
            <GoogleMapView
              origin={origin}
              destination={destination}
              maxDistance="30"
              filters={filters}
            />
          </APIProvider>
        ) : (
          <div className="map-routing__empty">
            <strong>
              {submitted && !interactiveMapAvailable
                ? 'Interactive map unavailable.'
                : 'No route loaded yet.'}
            </strong>
            <span>
              {submitted && !interactiveMapAvailable
                ? 'Use the external directions link below.'
                : destination
                  ? 'Add your starting point, then select Plan Route.'
                  : 'Choose a start and destination, then select Plan Route.'}
            </span>
            {submitted && externalDirectionsUrl && (
              <Button href={externalDirectionsUrl} target="_blank" rel="noopener noreferrer">
                Open directions in Google Maps
              </Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
};

export default MapRouting;
