import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../src/firebase';

// Collections are separate from the bake-off's (desserts / votes / settings/voting),
// so both sites can share one Firebase project without touching each other's data.
const DOORS = 'doors';
const VOTES = 'doorVotes';
const COMMENTS = 'doorComments';
const SETTINGS_DOC = ['settings', 'doorVoting'];

// ---- Personal (browser-local) ----

const VOTER_ID_KEY = 'dth_voter_id';
const NAME_KEY = 'dth_comment_name';

export const getVoterId = () => {
  let vid = localStorage.getItem(VOTER_ID_KEY);
  if (!vid) {
    vid = 'v_' + Math.random().toString(36).slice(2, 11) + '_' + Date.now();
    localStorage.setItem(VOTER_ID_KEY, vid);
  }
  return vid;
};

export const getSavedName = () => {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
};

export const saveName = (name) => {
  try { localStorage.setItem(NAME_KEY, name); } catch {}
};

// ---- Doors ----

export const fetchDoors = async () => {
  const snap = await getDocs(collection(db, DOORS));
  return snap.docs
    .map((d) => d.data())
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
};

export const saveDoor = async (door) => {
  await setDoc(doc(db, DOORS, door.id), door);
};

export const deleteDoorById = async (id) => {
  await deleteDoc(doc(db, DOORS, id));
  for (const name of [VOTES, COMMENTS]) {
    const snap = await getDocs(query(collection(db, name), where('doorId', '==', id)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }
};

// ---- Votes: one document per device, so a second vote replaces the first ----

export const fetchMyVote = async (voterId) => {
  const snap = await getDoc(doc(db, VOTES, voterId));
  return snap.exists() ? snap.data() : null;
};

export const fetchAllVotes = async () => {
  const snap = await getDocs(collection(db, VOTES));
  return snap.docs.map((d) => d.data());
};

export const saveVote = async (vote) => {
  await setDoc(doc(db, VOTES, vote.voterId), vote);
};

// ---- Comments ----

export const fetchComments = async () => {
  const snap = await getDocs(collection(db, COMMENTS));
  return snap.docs
    .map((d) => d.data())
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
};

export const saveComment = async (comment) => {
  await setDoc(doc(db, COMMENTS, comment.id), comment);
};

export const deleteCommentById = async (id) => {
  await deleteDoc(doc(db, COMMENTS, id));
};

// ---- Voting phase: 'upcoming' | 'open' | 'closed' ----

export const fetchPhase = async () => {
  const snap = await getDoc(doc(db, ...SETTINGS_DOC));
  const phase = snap.exists() ? snap.data().phase : null;
  return ['upcoming', 'open', 'closed'].includes(phase) ? phase : 'upcoming';
};

export const setPhase = async (phase) => {
  await setDoc(doc(db, ...SETTINGS_DOC), { phase });
};
