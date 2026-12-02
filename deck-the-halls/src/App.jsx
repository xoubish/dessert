import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, ArrowRight, Check, Gift, Lock, MessageCircle, Music, Pencil, Plus,
  RefreshCw, ScrollText, Trash2, Trophy, Upload, VolumeX, X, ZoomIn,
} from 'lucide-react';
import {
  getVoterId, getSavedName, saveName,
  fetchDoors, saveDoor, deleteDoorById,
  fetchMyVote, fetchAllVotes, saveVote,
  fetchComments, saveComment, deleteCommentById,
  fetchPhase, setPhase,
} from './storage';
import { startMusic, stopMusic } from './music';

// ---------- Contest wording (edit here) ----------

const VOTING_OPENS = 'Monday, December 7 at 12 pm (noon)';
const VOTING_CLOSES = 'Tuesday, December 8 at 10 am, just before the Holiday Coffee';
const ADMIN_KEY = import.meta.env.VITE_DOORS_ADMIN_KEY;

// ---------- Palette ----------

const C = {
  cream: '#FBF6EA',
  creamDark: '#F1E7D0',
  ink: '#1F2A24',
  red: '#A51C1C',
  redDark: '#7E1414',
  green: '#14553B',
  gold: '#E0B04A',
  snow: '#F5EBD6',
};
const serif = "'Fraunces', Georgia, serif";
const festive = "'Mountains of Christmas', 'Fraunces', serif";

const pageBg = {
  background: `
    radial-gradient(ellipse at top, rgba(224,176,74,0.16), transparent 55%),
    radial-gradient(ellipse at bottom, rgba(165,28,28,0.22), transparent 60%),
    linear-gradient(#0E3526, #0B2A1F)
  `,
  minHeight: '100vh',
  fontFamily: serif,
  color: C.snow,
};

// ---------- Helpers ----------

const newId = (p) => p + '_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();

// Doors are tall, so keep more pixels than a thumbnail would need, but stay well
// under Firestore's 1 MB document limit (the photo is stored inline as base64).
const resizeImage = (file, maxDim = 1200) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.8;
      let out = canvas.toDataURL('image/jpeg', quality);
      while (out.length > 900000 && quality > 0.4) {
        quality -= 0.1;
        out = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(out);
    };
    img.onerror = reject;
    img.src = e.target.result;
  };
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

const doorNo = (i) => String(i + 1).padStart(2, '0');

// Each device sees the doors in its own random order, so no door benefits from
// always being first. The order is derived from the device's voter id, so it stays
// the same across reloads, and adding a door doesn't reshuffle the others.
const hash = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  // final mixing step, so ids that differ by one character land far apart
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
};
const shuffleFor = (voterId, doors) =>
  doors.map((d) => [hash(voterId + '|' + d.id), d]).sort((a, b) => a[0] - b[0]).map(([, d]) => d);

// ---------- Decorations ----------

const Snow = () => {
  const flakes = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100,
    size: 8 + Math.random() * 14,
    duration: 9 + Math.random() * 14,
    delay: -Math.random() * 20,
    drift: (Math.random() * 80 - 40).toFixed(0) + 'px',
    opacity: 0.25 + Math.random() * 0.5,
    char: i % 3 === 0 ? '❅' : i % 3 === 1 ? '❆' : '•',
  })), []);
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
      {flakes.map((f, i) => (
        <span key={i} className="dth-flake" style={{
          left: f.left + '%', fontSize: f.size, opacity: f.opacity,
          animationDuration: f.duration + 's', animationDelay: f.delay + 's', '--drift': f.drift,
        }}>{f.char}</span>
      ))}
    </div>
  );
};

const Lights = () => {
  const colors = ['#E5484D', '#E0B04A', '#3FB37F', '#4C9BE8', '#E5484D', '#E0B04A', '#3FB37F', '#4C9BE8'];
  const bulbs = Array.from({ length: 16 }, (_, i) => i);
  return (
    <div aria-hidden="true" className="relative h-9 overflow-hidden" style={{ zIndex: 1 }}>
      <div className="absolute left-0 right-0 top-1.5 h-px" style={{ background: 'rgba(245,235,214,0.35)' }} />
      <div className="flex justify-around px-2">
        {bulbs.map((i) => (
          <span key={i} className={`dth-bulb ${i >= 9 ? 'hidden sm:block' : ''}`} style={{
            width: 10, height: 15, marginTop: 6 + (i % 2) * 4, borderRadius: '50% 50% 50% 50% / 40% 40% 60% 60%',
            background: colors[i % colors.length],
            boxShadow: `0 0 10px 2px ${colors[i % colors.length]}99`,
            animationDelay: (i % 4) * 0.6 + 's',
          }} />
        ))}
      </div>
    </div>
  );
};

const MusicButton = () => {
  const [playing, setPlaying] = useState(false);
  const [title, setTitle] = useState('');
  useEffect(() => () => stopMusic(), []);
  const toggle = () => {
    if (playing) { stopMusic(); setPlaying(false); setTitle(''); }
    else if (startMusic(setTitle)) setPlaying(true);
  };
  return (
    <button
      onClick={toggle}
      aria-pressed={playing}
      className="fixed bottom-4 right-4 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg text-sm transition-colors"
      style={{ background: playing ? C.gold : C.cream, color: C.ink, border: `1px solid ${C.gold}` }}
    >
      {playing ? <VolumeX size={16} /> : <Music size={16} />}
      <span>{playing ? (title ? `♪ ${title}` : 'Playing…') : 'Play carols'}</span>
    </button>
  );
};

const Shell = ({ children, width = 'max-w-6xl' }) => (
  <div style={pageBg} className="relative">
    <Snow />
    <Lights />
    <div className={`relative ${width} mx-auto px-4 sm:px-5 pb-24 pt-4 md:pt-8`} style={{ zIndex: 1 }}>
      {children}
    </div>
    <MusicButton />
  </div>
);

const BackButton = ({ onClick, label = 'Back to all doors' }) => (
  <button onClick={onClick} className="flex items-center gap-2 mb-6 text-sm tracking-wider uppercase hover:underline" style={{ color: C.snow }}>
    <ArrowLeft size={16} /> {label}
  </button>
);

const PhaseBanner = ({ phase }) => {
  if (phase === 'open') return null;
  return (
    <div className="max-w-2xl mx-auto mb-8 px-5 py-3 rounded-md flex items-center justify-center gap-3 text-sm text-center"
         style={{ background: 'rgba(251,246,234,0.1)', border: `1px solid ${C.gold}88` }}>
      {phase === 'upcoming'
        ? <><Gift size={16} style={{ color: C.gold }} className="shrink-0" /><span>Voting opens {VOTING_OPENS}. Have a look around until then.</span></>
        : <><Lock size={16} style={{ color: C.gold }} className="shrink-0" /><span>Voting is closed. The halls have been judged.</span></>}
    </div>
  );
};

// ---------- Main App ----------

export default function App() {
  const [doors, setDoors] = useState([]);
  const [comments, setComments] = useState([]);
  const [allVotes, setAllVotes] = useState(null); // only loaded once closed, or for admin
  const [myVote, setMyVote] = useState(null);
  const [phase, setPhaseState] = useState('upcoming');
  const [voterId] = useState(() => getVoterId());
  const [view, setView] = useState('gallery'); // gallery | door | rules | results | admin
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [status, setStatus] = useState(null);

  const isAdmin = useMemo(() => {
    try {
      return !!ADMIN_KEY && new URLSearchParams(window.location.search).get('admin') === ADMIN_KEY;
    } catch { return false; }
  }, []);

  const ordered = useMemo(() => shuffleFor(voterId, doors), [voterId, doors]);
  const entryIndex = (id) => doors.findIndex((d) => d.id === id);

  const toast = (type, msg) => {
    setStatus({ type, msg });
    setTimeout(() => setStatus(null), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [d, c, p, mine] = await Promise.all([
        fetchDoors(), fetchComments(), fetchPhase(), fetchMyVote(voterId),
      ]);
      setDoors(d);
      setComments(c);
      setPhaseState(p);
      setMyVote(mine);
      // Tallies stay off the page until voting closes (the admin can always see them).
      setAllVotes(p === 'closed' || isAdmin ? await fetchAllVotes() : null);
    } catch (err) {
      console.error(err);
      setLoadError(true);
    }
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [view, selectedId]);

  const castVote = async (doorId) => {
    try {
      const current = await fetchPhase();
      if (current !== 'open') {
        setPhaseState(current);
        toast('error', current === 'closed' ? 'Voting has closed.' : 'Voting is not open yet.');
        return;
      }
      const vote = { voterId, doorId, votedAt: Date.now() };
      await saveVote(vote);
      setMyVote(vote);
      if (allVotes) setAllVotes([...allVotes.filter((v) => v.voterId !== voterId), vote]);
      toast('success', 'Your vote is in!');
    } catch {
      toast('error', 'Could not save your vote. Try again.');
    }
  };

  const addComment = async (doorId, name, text) => {
    const comment = { id: newId('c'), doorId, voterId, name: name.trim(), text: text.trim(), createdAt: Date.now() };
    try {
      await saveComment(comment);
      saveName(comment.name);
      setComments((prev) => [...prev, comment]);
      return true;
    } catch {
      toast('error', 'Could not post your comment. Try again.');
      return false;
    }
  };

  const removeComment = async (id) => {
    if (!confirm('Delete this comment?')) return;
    try {
      await deleteCommentById(id);
      setComments((prev) => prev.filter((c) => c.id !== id));
    } catch {
      toast('error', 'Could not delete the comment.');
    }
  };

  const addDoor = async (data) => {
    const door = { id: newId('door'), ...data, createdAt: Date.now() };
    try {
      await saveDoor(door);
      setDoors((prev) => [...prev, door]);
      toast('success', 'Door added.');
      return true;
    } catch {
      toast('error', 'Could not save. The photo might be too large.');
      return false;
    }
  };

  const editDoor = async (id, updates) => {
    const existing = doors.find((d) => d.id === id);
    if (!existing) return false;
    const merged = { ...existing, ...updates, id };
    try {
      await saveDoor(merged);
      setDoors((prev) => prev.map((d) => (d.id === id ? merged : d)));
      toast('success', 'Door updated.');
      return true;
    } catch {
      toast('error', 'Could not save. The photo might be too large.');
      return false;
    }
  };

  const deleteDoor = async (id) => {
    if (!confirm('Delete this door, along with its votes and comments?')) return;
    try {
      await deleteDoorById(id);
      await loadData();
    } catch {
      toast('error', 'Could not delete the door.');
    }
  };

  const changePhase = async (next) => {
    try {
      await setPhase(next);
      setPhaseState(next);
      setAllVotes(await fetchAllVotes());
      toast('success', `Voting is now ${next === 'upcoming' ? 'not yet open' : next}.`);
    } catch {
      toast('error', 'Could not change the voting status.');
    }
  };

  const Toast = () => status && (
    <div role="status" className="fixed bottom-20 left-1/2 -translate-x-1/2 px-5 py-3 rounded-md shadow-lg text-sm z-50 text-center"
         style={{ background: status.type === 'success' ? C.green : C.red, color: C.cream, border: `1px solid ${C.gold}` }}>
      {status.msg}
    </div>
  );

  const goGallery = () => { setView('gallery'); setSelectedId(null); };
  const selectedIndex = ordered.findIndex((d) => d.id === selectedId);
  const commentsFor = (id) => comments.filter((c) => c.doorId === id);
  const myPick = myVote && doors.find((d) => d.id === myVote.doorId);

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={pageBg}>
        <div className="text-lg italic">Hanging the lights…</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 text-center" style={pageBg}>
        <div className="text-lg italic">The page could not reach the contest data.</div>
        <button onClick={loadData} className="px-5 py-2 rounded-md text-sm" style={{ background: C.cream, color: C.ink }}>Try again</button>
      </div>
    );
  }

  if (view === 'door' && selectedIndex >= 0) {
    const door = ordered[selectedIndex];
    return (
      <Shell width="max-w-3xl">
        <DoorPage
          key={door.id}
          door={door}
          index={entryIndex(door.id)}
          position={selectedIndex}
          total={ordered.length}
          phase={phase}
          myVote={myVote}
          myPick={myPick}
          comments={commentsFor(door.id)}
          isAdmin={isAdmin}
          onVote={() => castVote(door.id)}
          onComment={(name, text) => addComment(door.id, name, text)}
          onDeleteComment={removeComment}
          onBack={goGallery}
          onStep={(delta) => setSelectedId(ordered[(selectedIndex + delta + ordered.length) % ordered.length].id)}
        />
        <Toast />
      </Shell>
    );
  }

  if (view === 'rules') {
    return <Shell width="max-w-2xl"><RulesPage onBack={goGallery} /></Shell>;
  }

  if (view === 'results' && phase === 'closed') {
    return (
      <Shell width="max-w-4xl">
        <ResultsPage doors={doors} votes={allVotes || []} onBack={goGallery}
                     onOpen={(id) => { setSelectedId(id); setView('door'); }} />
      </Shell>
    );
  }

  if (view === 'admin' && isAdmin) {
    return (
      <Shell width="max-w-3xl">
        <AdminPage doors={doors} votes={allVotes || []} comments={comments} phase={phase}
                   onPhase={changePhase} onAdd={addDoor} onEdit={editDoor} onDelete={deleteDoor}
                   onBack={goGallery} onRefresh={loadData} />
        <Toast />
      </Shell>
    );
  }

  // ---------- Gallery ----------
  return (
    <Shell>
      <header className="text-center mb-8 md:mb-10">
        <div className="text-xs tracking-[0.4em] uppercase mb-3" style={{ color: C.gold }}>IPAC · Holiday 2026</div>
        <h1 style={{ fontFamily: festive, color: C.cream, textShadow: '0 2px 18px rgba(224,176,74,0.35)' }}
            className="text-6xl md:text-8xl font-bold leading-none">
          Deck the Halls
        </h1>
        <div className="text-lg md:text-xl italic mt-3" style={{ color: C.snow }}>
          The door decorating contest · you pick the Audience Favorite
        </div>
      </header>

      <div className="max-w-2xl mx-auto text-center mb-8">
        <p className="leading-relaxed" style={{ color: C.snow }}>
          Tap a door to see it up close, leave a comment, and give your one vote to the door you love most.
        </p>
        <p className="text-sm mt-2 opacity-80">
          One vote per device · comments welcome on every door · totals stay secret until voting closes
        </p>
      </div>

      <PhaseBanner phase={phase} />

      <div className="flex justify-center gap-8 md:gap-16 mb-8 py-4" style={{ borderTop: `1px solid ${C.gold}55`, borderBottom: `1px solid ${C.gold}55` }}>
        <Stat label="Doors" value={doors.length} />
        <Stat label="Comments" value={comments.length} />
        <Stat label="Your vote" value={myPick ? '✓' : '–'} />
      </div>

      <div className="flex justify-center gap-3 mb-8 flex-wrap">
        <PillButton onClick={() => setView('rules')}><ScrollText size={16} /> Rules</PillButton>
        {phase === 'closed' && (
          <PillButton onClick={() => setView('results')} solid><Trophy size={16} /> See the winner</PillButton>
        )}
        {isAdmin && <PillButton onClick={() => setView('admin')}><Plus size={16} /> Manage doors</PillButton>}
      </div>

      {myPick && phase === 'open' && (
        <div className="text-center text-sm mb-6 opacity-90">
          Your vote is on <strong>{myPick.title}</strong>. You can move it until voting closes.
        </div>
      )}

      {doors.length === 0 ? (
        <div className="text-center py-20 italic opacity-80">
          No doors yet. The photos arrive on December 7.
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {ordered.map((d) => (
            <DoorCard key={d.id} door={d} index={entryIndex(d.id)}
                      picked={myVote?.doorId === d.id}
                      commentCount={commentsFor(d.id).length}
                      onClick={() => { setSelectedId(d.id); setView('door'); }} />
          ))}
        </div>
      )}

      <footer className="text-center mt-16 pt-6 text-xs opacity-70" style={{ borderTop: `1px solid ${C.gold}33` }}>
        Happy holidays from IPAC · thank you to everyone who decorated
      </footer>
      <Toast />
    </Shell>
  );
}

// ---------- Small pieces ----------

const Stat = ({ label, value }) => (
  <div className="text-center">
    <div style={{ fontFamily: festive, color: C.gold }} className="text-4xl font-bold leading-none">{value}</div>
    <div className="text-xs tracking-[0.25em] uppercase mt-1 opacity-80">{label}</div>
  </div>
);

const PillButton = ({ children, onClick, solid = false }) => (
  <button onClick={onClick}
          className="px-5 py-2 rounded-full flex items-center gap-2 text-sm tracking-wider uppercase transition-opacity hover:opacity-85"
          style={solid
            ? { background: C.gold, color: C.ink, border: `2px solid ${C.gold}` }
            : { background: 'transparent', color: C.cream, border: `2px solid ${C.gold}` }}>
    {children}
  </button>
);

const DoorCard = ({ door, index, picked, commentCount, onClick }) => (
  <button onClick={onClick}
          className="group flex flex-col text-left rounded-lg overflow-hidden transition-transform duration-300 hover:-translate-y-1"
          style={{ background: C.cream, color: C.ink, boxShadow: picked ? `0 0 0 3px ${C.gold}, 0 8px 24px rgba(0,0,0,0.35)` : '0 6px 18px rgba(0,0,0,0.3)' }}>
    <div className="relative w-full aspect-[3/4] overflow-hidden" style={{ background: C.creamDark }}>
      {door.imageData
        ? <img src={door.imageData} alt={door.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        : <div className="w-full h-full flex items-center justify-center italic opacity-50">no photo</div>}
      <div className="absolute top-2 left-2 px-2 py-0.5 rounded text-xs tracking-[0.2em]" style={{ background: C.cream, color: C.ink }}>
        N<sup>o</sup> {doorNo(index)}
      </div>
      {picked && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded text-xs flex items-center gap-1 font-semibold" style={{ background: C.gold, color: C.ink }}>
          <Check size={12} /> Your pick
        </div>
      )}
    </div>
    <div className="p-3 sm:p-4">
      <h3 className="text-base sm:text-lg font-semibold leading-tight break-words">{door.title}</h3>
      <div className="mt-2 flex items-center gap-1.5 text-xs opacity-70">
        <MessageCircle size={13} /> {commentCount} {commentCount === 1 ? 'comment' : 'comments'}
      </div>
    </div>
  </button>
);

// ---------- Door Page ----------

const DoorPage = ({ door, index, position, total, phase, myVote, myPick, comments, isAdmin, onVote, onComment, onDeleteComment, onBack, onStep }) => {
  const [zoom, setZoom] = useState(false);
  const [voting, setVoting] = useState(false);
  const [name, setName] = useState(() => getSavedName());
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);

  const isMine = myVote?.doorId === door.id;

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e) => { if (e.key === 'Escape') setZoom(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  const handleVote = async () => {
    setVoting(true);
    await onVote();
    setVoting(false);
  };

  const handlePost = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPosting(true);
    const ok = await onComment(name, text);
    setPosting(false);
    if (ok) setText('');
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <BackButton onClick={onBack} />
        {total > 1 && (
          <div className="flex items-center gap-2 mb-6 text-sm">
            <button onClick={() => onStep(-1)} aria-label="Previous door" className="p-2 rounded-full" style={{ border: `1px solid ${C.gold}88` }}><ArrowLeft size={16} /></button>
            <span className="tabular-nums opacity-80">{position + 1} / {total}</span>
            <button onClick={() => onStep(1)} aria-label="Next door" className="p-2 rounded-full" style={{ border: `1px solid ${C.gold}88` }}><ArrowRight size={16} /></button>
          </div>
        )}
      </div>

      <div className="rounded-lg overflow-hidden" style={{ background: C.cream, color: C.ink, boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
        {door.imageData ? (
          <button onClick={() => setZoom(true)} className="relative block w-full" aria-label="Enlarge photo" style={{ background: '#0b2a1f' }}>
            <img src={door.imageData} alt={door.title} className="block mx-auto w-auto max-w-full" style={{ maxHeight: '80vh' }} />
            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full text-xs flex items-center gap-1" style={{ background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
              <ZoomIn size={13} /> Enlarge
            </span>
          </button>
        ) : (
          <div className="aspect-[3/4] flex items-center justify-center italic opacity-50">no photo</div>
        )}

        <div className="p-5 md:p-8">
          <div className="text-xs tracking-[0.25em] uppercase opacity-60 mb-1">Door N<sup>o</sup> {doorNo(index)}</div>
          <h1 className="text-3xl md:text-4xl font-semibold leading-tight mb-6 break-words">{door.title}</h1>

          {/* Vote */}
          {phase === 'upcoming' && (
            <div className="w-full py-4 rounded-md text-center text-sm tracking-wider uppercase flex items-center justify-center gap-2" style={{ background: C.creamDark }}>
              <Gift size={15} /> Voting opens {VOTING_OPENS}
            </div>
          )}
          {phase === 'closed' && (
            <div className="w-full py-4 rounded-md text-center text-sm tracking-wider uppercase flex items-center justify-center gap-2" style={{ background: C.creamDark }}>
              <Lock size={15} /> Voting closed{isMine ? ' · this was your pick' : ''}
            </div>
          )}
          {phase === 'open' && (isMine ? (
            <div className="w-full py-4 rounded-md text-center tracking-wider uppercase text-sm font-semibold flex items-center justify-center gap-2" style={{ background: C.gold, color: C.ink }}>
              <Check size={16} /> This door has your vote
            </div>
          ) : (
            <>
              <button onClick={handleVote} disabled={voting}
                      className="w-full py-4 rounded-md tracking-[0.2em] uppercase text-sm font-semibold transition-colors disabled:opacity-60"
                      style={{ background: C.red, color: C.cream }}>
                {voting ? 'Saving…' : myPick ? 'Move my vote to this door' : 'Vote for this door'}
              </button>
              {myPick && (
                <div className="text-xs text-center mt-2 opacity-70">
                  Your one vote is currently on “{myPick.title}”.
                </div>
              )}
            </>
          ))}

          {/* Comments */}
          <div className="mt-10 pt-6" style={{ borderTop: `1px solid ${C.creamDark}` }}>
            <h2 style={{ fontFamily: festive, color: C.red }} className="text-3xl font-bold mb-4">
              Comments {comments.length > 0 && <span className="text-xl opacity-70">({comments.length})</span>}
            </h2>

            {comments.length === 0 && <div className="italic opacity-60 mb-5">No comments yet. Be the first to say something nice.</div>}

            <ul className="space-y-3 mb-6">
              {comments.map((c) => (
                <li key={c.id} className="rounded-md px-4 py-3 flex gap-3 items-start" style={{ background: C.creamDark }}>
                  <div className="flex-1 min-w-0">
                    <div className="whitespace-pre-wrap break-words">{c.text}</div>
                    <div className="text-xs mt-1 opacity-70">— {c.name || 'Anonymous elf'}</div>
                  </div>
                  {isAdmin && (
                    <button onClick={() => onDeleteComment(c.id)} title="Delete comment" aria-label="Delete comment" className="p-1.5 rounded shrink-0" style={{ color: C.red }}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <form onSubmit={handlePost} className="space-y-3">
              <textarea
                value={text} onChange={(e) => setText(e.target.value)} maxLength={300}
                placeholder="What do you love about this door?"
                aria-label="Your comment"
                className="w-full h-24 px-4 py-3 rounded-md focus:outline-none"
                style={{ background: '#fff', border: `1px solid ${C.creamDark}`, fontFamily: serif }}
              />
              <div className="flex gap-3 flex-wrap">
                <input
                  value={name} onChange={(e) => setName(e.target.value)} maxLength={40}
                  placeholder="Your name (optional)"
                  aria-label="Your name, optional"
                  className="flex-1 min-w-[10rem] px-4 py-2 rounded-md focus:outline-none"
                  style={{ background: '#fff', border: `1px solid ${C.creamDark}`, fontFamily: serif }}
                />
                <button type="submit" disabled={posting || !text.trim()}
                        className="px-6 py-2 rounded-md tracking-wider uppercase text-sm disabled:opacity-50"
                        style={{ background: C.green, color: C.cream }}>
                  {posting ? 'Posting…' : 'Post comment'}
                </button>
              </div>
              <div className="text-xs opacity-60">Leave the name blank to stay anonymous. {text.length}/300</div>
            </form>
          </div>
        </div>
      </div>

      {zoom && (
        <div role="dialog" aria-label={door.title} onClick={() => setZoom(false)}
             className="fixed inset-0 z-50 overflow-auto" style={{ background: 'rgba(0,0,0,0.92)' }}>
          <button aria-label="Close" className="fixed top-4 right-4 p-2 rounded-full" style={{ background: C.cream, color: C.ink }}>
            <X size={20} />
          </button>
          <img src={door.imageData} alt={door.title} className="block mx-auto my-4" style={{ maxWidth: 'none', width: 'min(1200px, 160vw)' }} />
        </div>
      )}
    </>
  );
};

// ---------- Rules ----------

const RulesPage = ({ onBack }) => {
  const rules = [
    ['One vote per device', 'Pick the one door you love most. Changed your mind? Open another door and move your vote there, any time while voting is open.'],
    ['About that "per device"', 'We count devices, not people. If you are dedicated enough to round up extra phones and laptops to vote again, we salute your holiday spirit and will let it slide.'],
    ['Everyone sees a different order', 'The doors are shuffled into a random order for each device, so no door gets extra attention just for being listed first. The number on each door stays the same for everyone.'],
    ['Totals stay secret', 'Nobody sees vote counts while voting is open, so every door gets a fair look. The Audience Favorite is revealed on this page once voting closes.'],
    ['Comment on anything', 'Leave a comment on as many doors as you like, with your name or anonymously. Comments show up right away and do not count as votes. Keep it kind; unkind comments get removed.'],
    ['When', `Voting opens ${VOTING_OPENS} and closes ${VOTING_CLOSES}.`],
    ['The prize', 'The door with the most votes is the Audience Favorite and wins the grand prize. Everyone who decorated is entered in the raffle at the Holiday Coffee.'],
  ];
  return (
    <>
      <BackButton onClick={onBack} />
      <div className="rounded-lg p-6 md:p-10" style={{ background: C.cream, color: C.ink, boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
        <h1 style={{ fontFamily: festive, color: C.red }} className="text-5xl font-bold mb-6">How voting works</h1>
        <ol className="space-y-5">
          {rules.map(([title, body], i) => (
            <li key={i} className="flex gap-4">
              <div style={{ fontFamily: festive, background: C.green, color: C.cream }} className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-xl font-bold">{i + 1}</div>
              <div>
                <div className="font-semibold text-lg leading-tight">{title}</div>
                <div className="mt-1 leading-relaxed opacity-85">{body}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
};

// ---------- Results (only after voting closes) ----------

const ResultsPage = ({ doors, votes, onBack, onOpen }) => {
  const counts = {};
  votes.forEach((v) => { counts[v.doorId] = (counts[v.doorId] || 0) + 1; });
  const ranked = doors
    .map((d, i) => ({ ...d, index: i, count: counts[d.id] || 0 }))
    .sort((a, b) => b.count - a.count || a.index - b.index);
  const top = ranked[0]?.count || 0;
  const winners = top > 0 ? ranked.filter((r) => r.count === top) : [];
  // Runners-up fill the podium to three; everyone else is listed unranked, without counts.
  const runnersUp = top > 0 ? ranked.filter((r) => r.count < top && r.count > 0).slice(0, Math.max(0, 3 - winners.length)) : [];
  const shown = new Set([...winners, ...runnersUp].map((r) => r.id));
  const rest = ranked.filter((r) => !shown.has(r.id)).sort((a, b) => a.index - b.index);

  return (
    <>
      <BackButton onClick={onBack} />
      <div className="text-center mb-8">
        <div className="text-xs tracking-[0.4em] uppercase mb-2" style={{ color: C.gold }}>The votes are in</div>
        <h1 style={{ fontFamily: festive, color: C.cream }} className="text-6xl font-bold">
          Audience {winners.length > 1 ? 'Favorites' : 'Favorite'}
        </h1>
        {winners.length > 1 && <div className="italic mt-2">It's a tie!</div>}
      </div>

      {winners.length === 0 && <div className="text-center italic opacity-80 py-10">No votes were cast.</div>}

      <div className={`grid gap-5 mb-10 ${winners.length > 1 ? 'sm:grid-cols-2' : 'max-w-md mx-auto'}`}>
        {winners.map((w) => (
          <button key={w.id} onClick={() => onOpen(w.id)} className="flex flex-col text-left rounded-lg overflow-hidden"
                  style={{ background: C.cream, color: C.ink, boxShadow: `0 0 0 4px ${C.gold}, 0 12px 36px rgba(224,176,74,0.35)` }}>
            {w.imageData && <img src={w.imageData} alt={w.title} className="w-full aspect-[3/4] object-cover" />}
            <div className="p-5 text-center">
              <Trophy size={28} className="mx-auto mb-2" style={{ color: C.gold }} />
              <div className="text-2xl font-semibold leading-tight break-words">{w.title}</div>
              <div className="mt-1 opacity-70">{w.count} {w.count === 1 ? 'vote' : 'votes'} · Door N<sup>o</sup> {doorNo(w.index)}</div>
            </div>
          </button>
        ))}
      </div>

      {runnersUp.length > 0 && (
        <>
          <h2 style={{ fontFamily: festive, color: C.gold }} className="text-3xl font-bold text-center mb-4">Runners-up</h2>
          <div className="space-y-3 mb-10 max-w-xl mx-auto">
            {runnersUp.map((r) => (
              <button key={r.id} onClick={() => onOpen(r.id)} className="w-full text-left rounded-lg p-3 flex gap-4 items-center" style={{ background: C.cream, color: C.ink }}>
                <div className="w-14 h-[4.5rem] rounded overflow-hidden shrink-0" style={{ background: C.creamDark }}>
                  {r.imageData && <img src={r.imageData} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold leading-tight break-words">{r.title}</div>
                  <div className="text-sm opacity-70">{r.count} {r.count === 1 ? 'vote' : 'votes'}</div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {rest.length > 0 && (
        <>
          <h2 style={{ fontFamily: festive, color: C.gold }} className="text-3xl font-bold text-center mb-1">And the rest of the halls</h2>
          <div className="text-center text-sm italic opacity-80 mb-4">in entry order, with our thanks</div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {rest.map((r) => (
              <button key={r.id} onClick={() => onOpen(r.id)} className="flex flex-col text-left rounded-md overflow-hidden" style={{ background: C.cream, color: C.ink }}>
                <div className="w-full aspect-[3/4]" style={{ background: C.creamDark }}>
                  {r.imageData && <img src={r.imageData} alt="" loading="lazy" className="w-full h-full object-cover" />}
                </div>
                <div className="p-2 text-xs leading-tight break-words">{r.title}</div>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
};

// ---------- Admin ----------

const usePhotoPicker = () => {
  const [imageData, setImageData] = useState(null);
  const [imageErr, setImageErr] = useState(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageErr(null);
    if (!file.type.startsWith('image/')) { setImageErr('Please choose an image file.'); return; }
    try { setImageData(await resizeImage(file)); }
    catch { setImageErr('Could not read that image. iPhone HEIC photos may need exporting as JPEG first.'); }
  };
  const reset = () => { setImageData(null); setImageErr(null); };
  return { imageData, imageErr, pick, reset };
};

const fieldStyle = { background: '#fff', border: `1px solid ${C.creamDark}`, fontFamily: serif };

const AdminPage = ({ doors, votes, comments, phase, onPhase, onAdd, onEdit, onDelete, onBack, onRefresh }) => {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const photo = usePhotoPicker();

  const counts = {};
  votes.forEach((v) => { counts[v.doorId] = (counts[v.doorId] || 0) + 1; });

  const handleAdd = async () => {
    if (!title.trim() || !photo.imageData) return;
    setSaving(true);
    const ok = await onAdd({ title: title.trim(), imageData: photo.imageData });
    setSaving(false);
    if (ok) { setTitle(''); photo.reset(); }
  };

  const phases = [
    ['upcoming', 'Not yet open', 'Doors and comments are visible; nobody can vote.'],
    ['open', 'Open', 'Everyone can vote and move their vote. Totals are hidden.'],
    ['closed', 'Closed', 'Votes are locked and the winner is shown to everyone.'],
  ];

  return (
    <>
      <div className="flex items-center justify-between">
        <BackButton onClick={onBack} label="Back" />
        <button onClick={onRefresh} className="flex items-center gap-2 mb-6 text-sm tracking-wider uppercase hover:underline"><RefreshCw size={14} /> Refresh</button>
      </div>

      <h1 style={{ fontFamily: festive, color: C.cream }} className="text-5xl font-bold mb-6">Manage doors</h1>

      <div className="rounded-lg p-5 mb-6" style={{ background: C.cream, color: C.ink }}>
        <div className="text-xs tracking-[0.25em] uppercase mb-3 opacity-70">Voting status</div>
        <div className="grid sm:grid-cols-3 gap-2">
          {phases.map(([key, label, hint]) => (
            <button key={key} disabled={phase === key}
                    onClick={() => { if (confirm(`Set voting to "${label}"? ${hint}`)) onPhase(key); }}
                    className="text-left rounded-md p-3"
                    style={phase === key
                      ? { background: C.green, color: C.cream, border: `2px solid ${C.green}` }
                      : { background: '#fff', border: `2px solid ${C.creamDark}` }}>
              <div className="font-semibold flex items-center gap-2">{phase === key && <Check size={15} />}{label}</div>
              <div className="text-xs mt-1 opacity-80">{hint}</div>
            </button>
          ))}
        </div>
        <div className="text-sm mt-3 opacity-70">{votes.length} {votes.length === 1 ? 'vote' : 'votes'} cast so far · {comments.length} comments</div>
      </div>

      <div className="rounded-lg p-5 mb-8 space-y-4" style={{ background: C.cream, color: C.ink }}>
        <div className="text-xs tracking-[0.25em] uppercase opacity-70">Add a door</div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title of the masterpiece"
               aria-label="Door title" className="w-full px-4 py-2 rounded-md focus:outline-none" style={fieldStyle} />
        <div className="flex items-center gap-3 flex-wrap">
          <label className="px-4 py-2 rounded-md cursor-pointer text-sm tracking-wider uppercase flex items-center gap-2" style={{ background: C.ink, color: C.cream }}>
            <Upload size={14} /> {photo.imageData ? 'Change photo' : 'Choose photo'}
            <input type="file" accept="image/*" onChange={photo.pick} className="hidden" />
          </label>
          {photo.imageData && <img src={photo.imageData} alt="" className="w-12 h-16 object-cover rounded" />}
          <span className="text-xs opacity-60">Portrait photos work best. Photos are shrunk automatically.</span>
        </div>
        {photo.imageErr && <div className="text-sm" style={{ color: C.red }}>{photo.imageErr}</div>}
        <button onClick={handleAdd} disabled={saving || !title.trim() || !photo.imageData}
                className="w-full py-3 rounded-md tracking-[0.2em] uppercase text-sm disabled:opacity-50" style={{ background: C.red, color: C.cream }}>
          {saving ? 'Saving…' : '+ Add door'}
        </button>
      </div>

      <h2 className="text-xl font-semibold mb-3">Current doors ({doors.length})</h2>
      <div className="space-y-3">
        {doors.map((d, i) => (
          <AdminRow key={d.id} door={d} index={i} voteCount={counts[d.id] || 0}
                    commentCount={comments.filter((c) => c.doorId === d.id).length}
                    onEdit={onEdit} onDelete={onDelete} />
        ))}
        {doors.length === 0 && <div className="italic opacity-70 text-center py-8">No doors yet.</div>}
      </div>
      <p className="text-sm opacity-70 mt-6">To delete a comment, open the door from the gallery; each comment has a delete button while you are in admin mode.</p>
    </>
  );
};

const AdminRow = ({ door, index, voteCount, commentCount, onEdit, onDelete }) => {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(door.title);
  const [saving, setSaving] = useState(false);
  const photo = usePhotoPicker();

  const cancel = () => { setEditing(false); setTitle(door.title); photo.reset(); };

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    const updates = { title: title.trim() };
    if (photo.imageData) updates.imageData = photo.imageData;
    const ok = await onEdit(door.id, updates);
    setSaving(false);
    if (ok) { setEditing(false); photo.reset(); }
  };

  const thumb = photo.imageData || door.imageData;

  return (
    <div className="rounded-lg p-3" style={{ background: C.cream, color: C.ink }}>
      <div className="flex items-center gap-4">
        <div className="w-12 h-16 rounded overflow-hidden shrink-0" style={{ background: C.creamDark }}>
          {thumb && <img src={thumb} alt="" className="w-full h-full object-cover" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">N<sup>o</sup> {doorNo(index)} · {door.title}</div>
          <div className="text-xs opacity-70">{voteCount} {voteCount === 1 ? 'vote' : 'votes'} · {commentCount} {commentCount === 1 ? 'comment' : 'comments'}</div>
        </div>
        {!editing && (
          <>
            <button onClick={() => setEditing(true)} title="Edit" aria-label="Edit door" className="p-2 rounded"><Pencil size={16} /></button>
            <button onClick={() => onDelete(door.id)} title="Delete" aria-label="Delete door" className="p-2 rounded" style={{ color: C.red }}><Trash2 size={16} /></button>
          </>
        )}
      </div>
      {editing && (
        <div className="mt-3 space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label="Door title"
                 className="w-full px-3 py-2 rounded-md focus:outline-none" style={fieldStyle} />
          <label className="inline-flex px-3 py-2 rounded-md cursor-pointer text-xs tracking-wider uppercase items-center gap-2" style={{ background: C.ink, color: C.cream }}>
            <Upload size={14} /> Replace photo
            <input type="file" accept="image/*" onChange={photo.pick} className="hidden" />
          </label>
          {photo.imageErr && <div className="text-sm" style={{ color: C.red }}>{photo.imageErr}</div>}
          <div className="flex gap-2">
            <button onClick={save} disabled={saving || !title.trim()} className="flex-1 py-2 rounded-md tracking-wider uppercase text-sm disabled:opacity-50" style={{ background: C.red, color: C.cream }}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button onClick={cancel} disabled={saving} className="px-5 py-2 rounded-md tracking-wider uppercase text-sm" style={{ border: `1px solid ${C.ink}55` }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};
