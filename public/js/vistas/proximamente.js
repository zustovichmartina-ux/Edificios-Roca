/* Pantalla de los módulos que todavía no se hicieron. */
(function () {
  'use strict';
  window.VistaProximamente = function (cont, modulo) {
    cont.innerHTML =
      '<h1>' + modulo.nombre + '</h1>' +
      '<p class="bajada">Este módulo se arma en la Etapa ' + modulo.etapa + ' del plan (docs/plan.md).</p>' +
      '<div class="tarjeta"><p>Todavía no está disponible.</p>' +
      '<button class="secundario" onclick="App.ir(\'panel\')">Volver al panel</button></div>';
  };
})();
