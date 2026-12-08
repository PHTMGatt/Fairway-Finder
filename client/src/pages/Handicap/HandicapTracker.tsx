import React, { useState, useEffect, useCallback, useRef, FormEvent } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { QUERY_MY_TRIPS } from '../../utils/queries';
import { UPDATE_PLAYER_HANDICAP } from '../../utils/mutations';
import {
  searchCourses,
  getCourseById,
  type CourseDetails,
  type CourseSummary,
} from './HandicapAPI';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import Auth from '../../utils/auth';
import { parseRoundInput, savedPlayerHandicap, scoreDifferential } from './handicapMath';
import './HandicapTracker.css';

interface Trip {
  _id: string;
  name: string;
  courses: { name: string }[];
  players: { name: string; handicap?: number | null }[];
}

type Gender = 'male' | 'female';
type Feedback = { kind: 'error' | 'success' | 'info'; message: string } | null;
const emptyRatingInputs = { teeIndex: '', rating: '', slope: '' };

const courseOptionLabel = ({ club_name, course_name, location }: CourseSummary) =>
  [...new Set([club_name, course_name, location?.address].filter(Boolean))].join(' · ');

const HandicapTracker: React.FC = () => {
  const { data, loading } = useQuery<{ me: { trips: Trip[] } }>(QUERY_MY_TRIPS);
  const [updatePlayerHandicap] = useMutation(UPDATE_PLAYER_HANDICAP);

  const [tripId, setTripId] = useState('');
  const [player, setPlayer] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [gross, setGross] = useState('');
  const [handicap, setHandicap] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [courseMatches, setCourseMatches] = useState<CourseSummary[]>([]);
  const [courseId, setCourseId] = useState('');
  const [course, setCourse] = useState<CourseDetails | null>(null);
  const [{ teeIndex, rating, slope }, setRatingInputs] = useState(emptyRatingInputs);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const lookupRequest = useRef<AbortController | null>(null);
  const selectedTrip = data?.me.trips.find((trip) => trip._id === tripId);
  const tripCourse = selectedTrip?.courses[0]?.name ?? '';

  const clearSelectedTee = useCallback(() => {
    setRatingInputs((current) => current.teeIndex ? emptyRatingInputs : current);
  }, []);

  const cancelLookup = useCallback(() => {
    lookupRequest.current?.abort();
    lookupRequest.current = null;
    setSearching(false);
  }, []);

  useEffect(() => () => lookupRequest.current?.abort(), []);

  const clearCourseSearch = useCallback(() => {
    cancelLookup();
    setCourseMatches([]);
    setCourseId('');
    setCourse(null);
    clearSelectedTee();
  }, [cancelLookup, clearSelectedTee]);

  const runLookup = useCallback(async (request: (signal: AbortSignal) => Promise<void>) => {
    const controller = new AbortController();
    const { signal } = controller;
    lookupRequest.current = controller;
    setSearching(true);
    setFeedback(null);

    try {
      await request(signal);
    } catch (err) {
      if (signal.aborted) return;
      console.error('Error during handicap course lookup:', err);
      setCourseId('');
      setFeedback({
        kind: 'error',
        message: "Course lookup isn't available right now. Type the course rating and slope from your scorecard below.",
      });
    } finally {
      if (!signal.aborted) {
        lookupRequest.current = null;
        setSearching(false);
      }
    }
  }, []);

  const handleCourseSearch = useCallback(async (query: string) => {
    clearCourseSearch();
    if (!query.trim()) {
      setFeedback({ kind: 'info', message: 'Enter a course name to search for tee information.' });
      return;
    }

    await runLookup(async (signal) => {
      const matches = await searchCourses(query, signal);
      if (signal.aborted) return;
      setCourseMatches(matches);
      if (matches.length === 0) {
        setFeedback({ kind: 'info', message: 'No matching courses were found. Try a broader course name.' });
      }
    });
  }, [clearCourseSearch, runLookup]);

  const handleCourseSelection = (id: string) => {
    cancelLookup();
    setCourseId(id);
    setCourse(null);
    setFeedback(null);
    clearSelectedTee();
    if (!id) return;

    void runLookup(async (signal) => {
      const details = await getCourseById(id, signal);
      if (!signal.aborted) setCourse(details);
    });
  };

  useEffect(() => {
    if (!loading && data?.me.trips.length) {
      const trips = data.me.trips;
      setTripId((current) => trips.some((trip) => trip._id === current) ? current : trips[0]._id);
    }
  }, [loading, data]);

  useEffect(() => {
    if (selectedTrip) setPlayer((current) => current || selectedTrip.players[0]?.name || '');
  }, [selectedTrip]);

  useEffect(() => {
    const splitAmpersand = tripCourse.split('&')[0].trim();
    const firstTwoWords = splitAmpersand.split(/\s+/).slice(0, 2).join(' ');
    setSearchQuery(firstTwoWords);
    if (firstTwoWords) void handleCourseSearch(firstTwoWords);
  }, [handleCourseSearch, tripCourse, tripId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tripId || !player) {
      setFeedback({ kind: 'error', message: 'Choose a trip and a player first.' });
      return;
    }
    const round = parseRoundInput(gross, rating, slope);
    if (!round.ok) {
      setFeedback({ kind: 'error', message: round.message });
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
      setFeedback({ kind: 'success', message: `Saved ${player}'s round differential at ${idx.toFixed(1)}.` });
    } catch (err) {
      console.error('Error calculating handicap:', err);
      setFeedback({
        kind: 'error',
        message: 'The handicap could not be calculated or saved. Your existing player data was not changed.',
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

  const players = selectedTrip?.players ?? [];
  const availableTees = course?.tees[gender] ?? [];
  // Fresh result from this session wins; otherwise show what is already saved for the player.
  const shownHandicap = handicap ?? savedPlayerHandicap(players, player);

  return (
    <div className="handicap-page">
      <PageHeader title="Handicap Tracker" />

      {feedback && (
        <Notice
          tone={feedback.kind === 'error' ? 'danger' : feedback.kind}
          className="handicap-feedback"
          live="polite"
        >
          {feedback.message}
        </Notice>
      )}

      <Panel title={player ? `${player}’s round differential` : 'Round differential'} className="handicap-index">
        <p className="handicap-value">
          {shownHandicap !== null ? shownHandicap.toFixed(1) : '—'}
        </p>
      </Panel>
      <Panel title="Round and player" className="handicap-setup">
        <div className="handicap-grid">
          <Field label="Select Trip">
            <select
              value={tripId}
              onChange={(e) => {
                setTripId(e.target.value);
                setPlayer('');
                setGross('');
                setHandicap(null);
                clearCourseSearch();
                setRatingInputs(emptyRatingInputs);
                setFeedback(null);
              }}
            >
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
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    clearCourseSearch();
                    setFeedback(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCourseSearch(searchQuery);
                  }}
                />
                <Button
                  variant="secondary"
                  onClick={() => void handleCourseSearch(searchQuery)}
                  disabled={searching}
                >
                  {searching ? 'Searching…' : 'Search'}
                </Button>
              </div>
            )}
          </Field>

          {courseMatches.length > 0 && (
            <Field label="Matching Course" className="handicap-grid__wide">
              <select value={courseId} onChange={(e) => handleCourseSelection(e.target.value)}>
                <option value="">Choose a matching course</option>
                {courseMatches.map((match) => (
                  <option key={match.id} value={match.id}>{courseOptionLabel(match)}</option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Gender">
            <select
              value={gender}
              onChange={(e) => {
                setGender(e.target.value as Gender);
                clearSelectedTee();
              }}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </Field>

          <Field
            label="Tee Color"
            hint={course && availableTees.length === 0 ? 'No ratings for these tees. Enter the rating and slope from your scorecard below.' : undefined}
          >
            <select
              value={teeIndex}
              onChange={(e) => {
                const index = e.target.value;
                const tee = index ? availableTees[Number(index)] : undefined;
                if (tee) {
                  setRatingInputs({ teeIndex: index, rating: String(tee.course_rating), slope: String(tee.slope_rating) });
                } else {
                  clearSelectedTee();
                }
              }}
              disabled={availableTees.length === 0 || searching}
            >
              <option value="">-- Select Tee --</option>
              {availableTees.map((tee, index) => (
                <option key={index} value={index}>
                  {tee.tee_name} ({tee.course_rating} / {tee.slope_rating})
                </option>
              ))}
            </select>
          </Field>
        </div>

        <h2 className="handicap-score-title">Score and tee ratings</h2>
        <form className="handicap-grid" onSubmit={handleSubmit}>
          <p className="handicap-message">
            Rating and slope are printed on the scorecard for your tee. Picking a tee above fills them in.
          </p>
          <Field label="Course Rating">
            <input
              id="hc-rating"
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder="e.g. 70.4"
              value={rating}
              onChange={(e) => {
                const value = e.target.value;
                setRatingInputs((current) => ({ ...current, rating: value }));
              }}
              required
            />
          </Field>
          <Field label="Slope">
            <input
              id="hc-slope"
              type="number"
              inputMode="numeric"
              placeholder="e.g. 125"
              value={slope}
              onChange={(e) => {
                const value = e.target.value;
                setRatingInputs((current) => ({ ...current, slope: value }));
              }}
              required
            />
          </Field>
          <Field label="Gross Score" className="handicap-grid__wide">
            <input
              id="hc-gross"
              inputMode="numeric"
              type="number"
              value={gross}
              onChange={(e) => setGross(e.target.value)}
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
              }}
            >
              Clear
            </Button>
          </div>
        </form>
      </Panel>


    </div>
  );
};

export default HandicapTracker;
