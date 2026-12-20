import React, { useState, useEffect, useCallback, useRef, FormEvent } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import { QUERY_MY_TRIPS } from '../../utils/queries';
import { UPDATE_PLAYER_HANDICAP } from '../../utils/mutations';
import {
  searchCourses,
  getCourseById,
  TeeBox,
} from './HandicapAPI';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import Auth from '../../utils/auth';
import {
  handicapSetupHint,
  keepTripSelection,
  noCourseMatchMessage,
  parseRoundInput,
  roundFieldErrors,
  savedCourseRating,
  savedPlayerHandicap,
  scoreDifferential,
} from './handicapMath';
import HandicapHelp from './HandicapHelp';
import './HandicapTracker.css';

interface Trip {
  _id: string;
  name: string;
  courses: { name: string; source?: string | null; courseRating?: number | null; slope?: number | null }[];
  players: { name: string; handicap?: number | null }[];
}

type Gender = 'male' | 'female';
type Feedback = { kind: 'error' | 'success' | 'info'; message: string } | null;

const HandicapTracker: React.FC = () => {
  const navigate = useNavigate();
  const { data, loading } = useQuery<{ me: { trips: Trip[] } }>(QUERY_MY_TRIPS);
  const [updatePlayerHandicap] = useMutation(UPDATE_PLAYER_HANDICAP);

  const [tripId, setTripId] = useState('');
  const [player, setPlayer] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [teeColor, setTeeColor] = useState('');
  const [gross, setGross] = useState('');
  const [handicap, setHandicap] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableTees, setAvailableTees] = useState<string[]>([]);
  const [teeData, setTeeData] = useState<TeeBox[]>([]);
  const [rating, setRating] = useState('');
  const [slope, setSlope] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ReturnType<typeof roundFieldErrors>>({});

  const handleCourseSearch = useCallback(
    async (manualQuery?: string, requestedGender: Gender = gender) => {
      const raw = manualQuery !== undefined ? manualQuery : searchQuery;
      const cleaned = raw.toLowerCase().replace(/[^a-z0-9\s]/gi, '').trim();
      if (!cleaned) {
        setAvailableTees([]);
        setTeeColor('');
        setFeedback({ kind: 'info', message: 'Enter a course name to search for tee information.' });
        return;
      }

      setSearching(true);
      setFeedback(null);
      try {
        const results = await searchCourses(cleaned);

        if (results.length === 0) {
          setAvailableTees([]);
          setTeeColor('');
          setFeedback({ kind: 'info', message: noCourseMatchMessage(raw) });
          return;
        }

        const firstId = results[0].id;
        const details = await getCourseById(String(firstId));
        const teeList: TeeBox[] = details.tees[requestedGender] || [];
        const names = teeList.map((t) => t.tee_name);
        setTeeData(teeList);
        setAvailableTees(names);
        setTeeColor(names[0] || '');
        if (teeList[0]) {
          setRating(String(teeList[0].course_rating));
          setSlope(String(teeList[0].slope_rating));
        }
        if (names.length === 0) {
          setFeedback({ kind: 'info', message: `No ${requestedGender} tee data is available for this course.` });
        }
      } catch (err) {
        console.error('Error during handleCourseSearch:', err);
        setAvailableTees([]);
        setTeeColor('');
        setFeedback({
          kind: 'error',
          message: "Course lookup isn't available right now. Type the course rating and slope from your scorecard below.",
        });
      } finally {
        setSearching(false);
      }
    },
    [searchQuery, gender]
  );

  // Saving a round refetches the trips; that must not jump back to the first trip.
  useEffect(() => {
    if (!loading && data?.me.trips.length) {
      setTripId((current) => keepTripSelection(current, data.me.trips.map((t) => t._id)));
    }
  }, [loading, data]);

  // Latest search function, read by the trip effect below without making the
  // effect re-run on every keystroke (that used to snap the box back to the trip course).
  const searchRef = useRef(handleCourseSearch);
  searchRef.current = handleCourseSearch;

  // Set up a trip once, when it is chosen: not again on every refetch (that used to wipe
  // the golfer's choices and re-run the course lookup after each saved round).
  const preparedTripRef = useRef('');
  useEffect(() => {
    const trip = data?.me.trips.find((t) => t._id === tripId);
    if (!trip || preparedTripRef.current === tripId) return;
    preparedTripRef.current = tripId;

    setPlayer((current) => current || trip.players[0]?.name || '');

    // Rating and slope already on the trip (the demo round has fixed ones): use them, no lookup.
    const saved = savedCourseRating(trip.courses[0]);
    if (saved) {
      setRating(String(saved.rating));
      setSlope(String(saved.slope));
      setSearchQuery('');
      setAvailableTees([]);
      setTeeColor('');
      return;
    }

    const rawName = trip.courses[0]?.name || '';
    const splitAmpersand = rawName.split('&')[0].trim();
    const firstTwoWords = splitAmpersand.split(/\s+/).slice(0, 2).join(' ');
    setSearchQuery(firstTwoWords);
    void searchRef.current(firstTwoWords);
  }, [tripId, data]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tripId || !player) {
      setFeedback({ kind: 'error', message: 'Choose a trip and a player first.' });
      return;
    }
    const errors = roundFieldErrors(gross, rating, slope);
    setFieldErrors(errors);
    const round = parseRoundInput(gross, rating, slope);
    if (!round.ok || Object.keys(errors).length > 0) {
      setFeedback({
        kind: 'error',
        message: errors.index ?? 'Fix the highlighted field below, then save again.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const idx = scoreDifferential(round.gross, round.rating, round.slope);
      await updatePlayerHandicap({
        variables: { tripId, name: player, handicap: idx },
      });
      setHandicap(idx);
      setGross('');
      setFieldErrors({});
      setFeedback({ kind: 'success', message: `Saved ${player}'s handicap index at ${idx.toFixed(1)}.` });
    } catch (err) {
      console.error('Error calculating handicap:', err);
      setFeedback({
        kind: 'error',
        message: `The round could not be saved${err instanceof Error && err.message ? ` (${err.message})` : ''}. Nothing was changed; check the numbers and try again.`,
      });
    } finally {
      setSaving(false);
    }
  };

  if (!Auth.loggedIn()) {
    return (
      <div className="handicap-page">
        <PageHeader title="Handicap Tracker" />
        <Panel as="div" className="auth-card">
          <p className="handicap-message">Log in to track handicaps for the players on your trips.</p>
          <div className="handicap-actions">
            <Button to="/login">Log In</Button>
            <Button to="/" variant="secondary">Try the Guest Demo</Button>
          </div>
        </Panel>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="handicap-page">
        <PageHeader title="Handicap Tracker" />
        <Notice>Loading your trips…</Notice>
      </div>
    );
  }

  const selectedTrip = data?.me.trips.find((t) => t._id === tripId);
  const players = selectedTrip?.players ?? [];
  const tripCount = data?.me.trips.length ?? 0;
  const setupHint = handicapSetupHint(tripCount, players.length);
  const tripCourse = selectedTrip?.courses?.[0]?.name ?? '';
  // Fresh result from this session wins; otherwise show what is already saved for the player.
  const shownHandicap = handicap ?? savedPlayerHandicap(players, player);

  return (
    <div className="handicap-page">
      <PageHeader title="Handicap Tracker" />
      <HandicapHelp />

      {feedback && (
        <Notice
          tone={feedback.kind === 'error' ? 'danger' : feedback.kind}
          className="handicap-feedback"
          live="polite"
        >
          {feedback.message}
        </Notice>
      )}

      {setupHint && (
        <Notice className="handicap-feedback handicap-empty" live="polite">
          <span>{setupHint}</span>
          {tripCount === 0 && (
            <Button type="button" onClick={() => navigate('/courses')}>
              Start a round
            </Button>
          )}
        </Notice>
      )}

      <Panel as="div" className="handicap-setup">
        <div className="handicap-grid">
          <Field label="Select Trip">
            <select
              value={tripId}
              onChange={(e) => {
                setTripId(e.target.value);
                setPlayer('');
                setGross('');
                setHandicap(null);
                setAvailableTees([]);
                setTeeColor('');
                setFeedback(null);
              }}
            >
              {tripCount === 0 && <option value="">No rounds yet</option>}
              {data?.me.trips.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Select Player">
            <select
              value={player}
              onChange={(e) => {
                setPlayer(e.target.value);
                setHandicap(null);
              }}
            >
              {players.length === 0 && <option value="">No players yet</option>}
              {players.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Trip Course">
            <input value={tripCourse} disabled />
          </Field>

          <Field label="Look Up Course (optional)">
            {({ id }) => (
              <div className="handicap-search">
                <input
                  id={id}
                  className="ff-input"
                  type="text"
                  placeholder="Course name…"
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <Button
                  variant="secondary"
                  onClick={() => handleCourseSearch()}
                  disabled={searching}
                >
                  {searching ? 'Searching…' : 'Search'}
                </Button>
              </div>
            )}
          </Field>

          <Field label="Gender">
            <select
              value={gender}
              onChange={(e) => {
                const nextGender = e.target.value as Gender;
                setGender(nextGender);
                if (searchQuery.trim()) {
                  handleCourseSearch(undefined, nextGender);
                }
              }}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </Field>

          <Field label="Tee Color">
            <select
              value={teeColor}
              onChange={(e) => {
                const name = e.target.value;
                setTeeColor(name);
                const tee = teeData.find((t) => t.tee_name === name);
                if (tee) {
                  setRating(String(tee.course_rating));
                  setSlope(String(tee.slope_rating));
                }
              }}
              disabled={availableTees.length === 0 || searching}
            >
              <option value="">-- Select Tee --</option>
              {availableTees.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <form className="handicap-grid" onSubmit={handleSubmit}>
          <p className="handicap-message">
            Rating and slope are printed on the scorecard next to your tee. Picking a tee above fills them in.
          </p>
          <Field
            label="Course Rating"
            hint="What a scratch golfer shoots here, e.g. 70.4"
            error={fieldErrors.rating}
          >
            <input
              id="hc-rating"
              autoComplete="off"
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder="e.g. 70.4"
              value={rating}
              onChange={(e) => {
                setRating(e.target.value);
                setFieldErrors((current) => ({ ...current, rating: undefined, index: undefined }));
              }}
              required
            />
          </Field>
          <Field label="Slope" hint="How hard it is for others; 113 is average" error={fieldErrors.slope}>
            <input
              id="hc-slope"
              autoComplete="off"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 125"
              value={slope}
              onChange={(e) => {
                setSlope(e.target.value);
                setFieldErrors((current) => ({ ...current, slope: undefined, index: undefined }));
              }}
              required
            />
          </Field>
          <Field
            label="Gross Score"
            hint="Your total strokes for the 18 holes"
            error={fieldErrors.gross}
            className="handicap-grid__wide"
          >
            <input
              id="hc-gross"
              autoComplete="off"
              inputMode="numeric"
              type="number"
              value={gross}
              onChange={(e) => {
                setGross(e.target.value);
                setFieldErrors((current) => ({ ...current, gross: undefined, index: undefined }));
              }}
              required
            />
          </Field>

          <div className="handicap-actions">
            <Button type="submit" disabled={saving || searching}>
              {saving ? 'Saving…' : 'Save Round'}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setGross('');
                setHandicap(null);
                setFeedback(null);
                setFieldErrors({});
              }}
            >
              Clear
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title="Your Handicap Index">
        <p className="handicap-value">
          {shownHandicap !== null ? shownHandicap.toFixed(1) : '—'}
        </p>
        {shownHandicap === null && <p className="handicap-value-note">Save a round to see your index here.</p>}
      </Panel>
    </div>
  );
};

export default HandicapTracker;
