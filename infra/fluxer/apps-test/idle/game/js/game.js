steps.push('游戏');
document.addEventListener('DOMContentLoaded', function () {
  steps.push('网页好了');
  function draw() { document.getElementById('gold').textContent = state.gold; }
  function add(n) { state.gold += n; put(); draw(); }
  draw();
  setInterval(function () { add(1); }, 200);
  document.getElementById('more').onclick = function () { add(100); new Audio('sound/tick.wav').play(); };
  document.getElementById('again').onclick = function () { location.reload(); };
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="css/late.css">');
  var late = new Image();
  late.id = 'late';
  late.src = './img/coin.png';
  document.body.appendChild(late);
});
window.onload = function () { steps.push('都好了'); };
