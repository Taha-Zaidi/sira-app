// Ticket history / comments mein "kisne kiya" likhne ke chhote helpers

export const SYSTEM_ACTOR = {
  actor: null,
  actorName: "Wazuh Integration",
  actorRole: "System",
};

export const INTEL_ACTOR = {
  actor: null,
  actorName: "Threat Intel",
  actorRole: "System",
};

// req.user -> activity ka actor (env SuperAdmin ka DB _id nahi hota, isliye null + naam snapshot)
export const actorFromUser = (user) => ({
  actor: user.isEnvSuperAdmin ? null : user._id,
  actorName: user.name,
  actorRole: user.role,
});

// req.user -> comment ka sender
export const senderFromUser = (user) => ({
  sender: user.isEnvSuperAdmin ? null : user._id,
  senderName: user.name,
  senderRole: user.role,
});
