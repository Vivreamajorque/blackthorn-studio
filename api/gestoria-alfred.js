// Chat interne désactivé le 10 décembre 2026 (réversible) : Amely passe par Muse.
// Les outils MCP alfred_* et l'OAuth MCP restent inchangés dans server/mcp.cjs.
const MESSAGE = 'Le chat interne est désactivé. Passe par Muse pour piloter le QG.';
async function converse() { return { error: MESSAGE, disabled: true }; }
module.exports = async (req, res) => {
  res.status(410).json({ error: MESSAGE, disabled: true });
};
module.exports.converse = converse;
