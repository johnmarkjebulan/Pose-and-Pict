// Sessions finish only through an authorized explicit Complete Session action.
// Keep this compatibility function for existing routes; never auto-complete.
async function autoCompleteDueSessions() { return 0; }
module.exports = { autoCompleteDueSessions };
