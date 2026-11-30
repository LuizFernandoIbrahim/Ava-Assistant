const state = (globalThis.__liaChatActivity ??= { active: 0 });

export function chatStarted() {
  state.active += 1;
}

export function chatFinished() {
  state.active = Math.max(0, state.active - 1);
}

export function activeChats() {
  return state.active;
}

export async function yieldToChat(maxWaitMs = 90_000, pollMs = 500) {
  const start = Date.now();
  while (state.active > 0 && Date.now() - start < maxWaitMs) {
    await new Promise((r) => setTimeout(r, pollMs));
  }
}
