import { auth, db } from './firebaseConfig.js';
import { ACTIVITY_LOGS } from './constants.js';
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export async function logActivity({ action, actorId, actorName, targetType, targetId, message }) {
  try {
    const user = auth.currentUser;
    await addDoc(collection(db, ACTIVITY_LOGS), {
      action,
      actorId: actorId || user?.uid || 'system',
      actorName: actorName || user?.displayName || user?.email || 'System',
      targetType: targetType || 'system',
      targetId: targetId || '',
      message: message || action,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.warn('Activity logging failed. Main app flow continues.', error?.message || error);
  }
}

export async function getRecentActivityLogs(max = 10) {
  try {
    const q = query(collection(db, ACTIVITY_LOGS), orderBy('createdAt', 'desc'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn('Failed to load activity logs.', error?.message || error);
    return [];
  }
}
