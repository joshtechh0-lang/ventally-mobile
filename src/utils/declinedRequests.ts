import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Remembers which requests THIS listener declined, so the Activity list can say "Declined"
 * instead of "Missed". (For chats the server uses the same status for "declined", "taken by
 * someone else" and "the venter cancelled", so the phone has to remember what the listener did.)
 */
const KEY = 'listener_declined_request_ids';
const MAX = 300;

export const markRequestDeclined = async (id?: string | null): Promise<void> => {
  if (!id) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(id)) list.push(id);
    await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch (_) {}
};

export const getDeclinedRequestIds = async (): Promise<Set<string>> => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return new Set<string>(raw ? JSON.parse(raw) : []);
  } catch (_) {
    return new Set<string>();
  }
};
