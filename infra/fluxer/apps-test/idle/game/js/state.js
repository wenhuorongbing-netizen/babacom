steps.push('存档');
var state = { gold: 0 };
try { state = JSON.parse(localStorage.gold) || state; } catch (e) {}
function put() { localStorage.gold = JSON.stringify(state); }
