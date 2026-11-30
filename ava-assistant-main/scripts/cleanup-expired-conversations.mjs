import { deleteExpiredConversations } from "../lib/store.js";

const count = await deleteExpiredConversations();
console.log(`[${new Date().toISOString()}] ${count} conversa(s) expirada(s) removida(s).`);
process.exit(0);
