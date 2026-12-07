/* Modal "Criar / Alterar Plantão" compartilhado entre as escalas (semanal e
   mensal). Carregue depois do app.js e antes do script da página:

     <script src="/app.js"></script>
     <script src="/shift-modal.js"></script>
     <script src="/weekly-schedule.js"></script>  (ou monthly-schedule.js)

   O HTML do modal (e da confirmação de "Marcar como pago") fica aqui e é
   inserido no fim do <body>. A página informa, por shiftModalHooks, como
   salvar o plantão editado e qual card recebe o foco depois. Abrir:
   openShiftEdit(shift, { sector, key, ref }) e openShiftCreate(key, sector).
   Os selects de setor e profissionais são preenchidos pela página
   (fillSelect). */
/* String.raw: mantém as barras dos pattern (\d) como no HTML. */
const SHIFT_MODAL_HTML = String.raw`<!-- Confirmação ao salvar um plantão marcado como pago (Pagamentos ›
     Marcar como pago: Sim) no "Alterar Plantão". -->
<dialog id="paid-confirm-modal" class="pp-modal pp-confirm-modal" aria-labelledby="paid-confirm-title" aria-describedby="paid-confirm-desc">
  <div class="pp-modal__layout">
    <div class="pp-modal__header">
      <h2 id="paid-confirm-title" class="pp-confirm-modal__title">
        <pp-icon type="tools" name="info" class="size-8" aria-hidden="true"></pp-icon>Plantão pago
      </h2>
      <button type="button" class="pp-modal__close" aria-label="Fechar" data-paid-confirm-cancel>
        <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
      </button>
    </div>
    <div class="pp-confirm-modal__body" id="paid-confirm-desc">
      <p class="pp-confirm-modal__heading">Atenção: você marcou o plantão como pago.</p>
      <p>Marcando o plantão como pago, o mesmo não poderá ser alterado, e o seu saldo será zerado nos relatórios.<br />
        Caso não tenha pagamentos lançados para este plantão, recomendamos que efetue o lançamento dos valores pagos.</p>
      <p>Deseja continuar?</p>
    </div>
    <div class="pp-modal__footer gap-2.5">
      <button type="button" class="pp-btn pp-btn--secondary pp-btn--outline" data-paid-confirm-cancel>
        <pp-icon type="tools" name="cancel" tone="solid" color="currentColor" class="size-5"></pp-icon>Cancelar
      </button>
      <button type="button" class="pp-btn" data-paid-confirm-accept>
        <pp-icon type="ui" name="circleCheck" class="size-5"></pp-icon>Sim, salvar alterações.
      </button>
    </div>
  </div>
</dialog>

<!-- Cancelar agenda: pede o cancelamento do plantão aberto no "Alterar Plantão". -->
<dialog id="cancel-schedule-modal" class="pp-modal pp-confirm-modal pp-cancel-modal" aria-labelledby="cancel-schedule-title">
  <form class="pp-modal__layout" data-cancel-schedule-form novalidate>
    <div class="pp-modal__header">
      <h2 id="cancel-schedule-title" class="pp-confirm-modal__title">
        <pp-icon type="services" name="exit" class="size-7" aria-hidden="true"></pp-icon>
        <span>Cancelar agenda<span data-cancel-schedule-of> de <strong data-cancel-schedule-name></strong></span></span>
      </h2>
      <button type="button" class="pp-modal__close" aria-label="Fechar" data-cancel-schedule-close>
        <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
      </button>
    </div>
    <div class="pp-cancel-modal__body">
      <dl class="pp-cancel-modal__info">
        <div>
          <dt><pp-icon type="sidebar" name="calendar" aria-hidden="true"></pp-icon>Data e hora</dt>
          <dd class="pp-cancel-modal__when" data-cancel-schedule-when></dd>
        </div>
        <div>
          <dt><pp-icon type="services" name="location" aria-hidden="true"></pp-icon>Local e setor</dt>
          <dd data-cancel-schedule-place></dd>
        </div>
      </dl>
      <div class="pp-field">
        <label for="cancel-schedule-reason" class="pp-select-label">Motivo</label>
        <select id="cancel-schedule-reason" name="reason" class="pp-select" required aria-describedby="cancel-schedule-error">
          <option value="">Selecione</option>
          <option>Problema de saúde</option>
          <option>Compromisso pessoal</option>
          <option>Troca não realizada</option>
          <option>Erro na escala</option>
          <option>Outro</option>
        </select>
      </div>
      <p id="cancel-schedule-error" class="pp-cancel-modal__error" role="alert" data-cancel-schedule-error hidden>Selecione o motivo do cancelamento.</p>
      <div>
        <label for="cancel-schedule-message" class="pp-cancel-modal__label">Mensagem <span>(opcional)</span></label>
        <textarea id="cancel-schedule-message" name="message" rows="3" class="pp-textarea"></textarea>
      </div>
      <p class="pp-cancel-modal__note">A solicitação fica pendente na lista de cancelamentos até ser aprovada por um gestor.</p>
    </div>
    <div class="pp-modal__footer gap-2.5">
      <button type="button" class="pp-btn pp-btn--secondary pp-btn--outline" data-cancel-schedule-close>
        <pp-icon type="tools" name="cancel" tone="solid" color="currentColor" class="size-5"></pp-icon>Voltar
      </button>
      <button type="submit" class="pp-btn">
        <pp-icon type="ui" name="circleCheck" class="size-5"></pp-icon>Criar solicitação
      </button>
    </div>
  </form>
</dialog>

<dialog id="create-shift-modal" class="pp-modal pp-shift-modal" aria-labelledby="create-shift-title">
  <form id="create-shift-form" class="pp-modal__layout">
    <div class="pp-modal__header pp-shift-header">
      <div class="pp-shift-title-group">
        <h2 id="create-shift-title" class="pp-shift-title font-red-hat-display">
          <pp-icon type="services" name="duty" class="size-8"></pp-icon>
          <span data-shift-title>Criar Plantão</span>
        </h2>
        <button type="button" class="pp-shift-history-btn" title="Histórico de alterações" aria-pressed="false" data-shift-history data-edit-only hidden>
          <pp-icon type="tools" name="history" class="size-5"></pp-icon>
          <span>Histórico de alterações</span>
        </button>
      </div>
      <div class="pp-shift-header-actions">
        <span>Informar:</span>
        <label class="pp-check-field">
          <span class="pp-check">
            <input type="checkbox" name="inform-coordinators" class="sr-only" />
            <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
          </span>
          Coordenador(es)
        </label>
        <label class="pp-check-field">
          <span class="pp-check">
            <input type="checkbox" name="inform-professionals" class="sr-only" />
            <pp-icon type="ui" name="check" stroke-width="3"></pp-icon>
          </span>
          Profissional(is)
        </label>
        <span>Opções:</span>
        <button type="button" class="pp-btn pp-btn--secondary pp-btn--outline pp-btn--icon" title="Cancelar agenda" aria-label="Cancelar agenda" data-shift-cancel-schedule data-edit-only hidden>
          <pp-icon type="services" name="exit" class="size-5" tone="solid" color="secondary"></pp-icon>
        </button>
        <button type="button" class="pp-btn pp-btn--secondary pp-btn--outline" title="Limpar campos" aria-label="Limpar campos" data-shift-reset data-create-only>
          <pp-icon type="tools" name="clear" class="size-5" tone="solid" color="secondary"></pp-icon><span>Limpar campos</span>
        </button>
        <button type="button" class="pp-btn pp-btn--red pp-btn--outline pp-btn--icon" title="Excluir plantão" aria-label="Excluir plantão" data-shift-delete data-edit-only hidden>
          <pp-icon type="tools" name="delete" class="size-5"></pp-icon>
        </button>
        <button type="submit" class="pp-btn">
          <pp-icon type="ui" name="circleCheck" class="size-5"></pp-icon><span data-shift-submit>Salvar e criar plantão</span>
        </button>
      </div>
      <button type="button" class="pp-modal__close" aria-label="Fechar" data-shift-close>
        <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
      </button>
    </div>
    <div class="pp-shift-content scrollbar-slim">
      <nav class="pp-shift-nav" aria-label="Seções do plantão">
        <button type="button" class="pp-nav-item pp-shift-nav-item" aria-current="page" data-shift-section="informacoes">
          <pp-icon type="modalProfessionals" name="info" class="size-5"></pp-icon><span>Informações</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="detalhes">
          <pp-icon type="modalProfessionals" name="medic" class="size-5"></pp-icon><span>Detalhes</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="produtividade">
          <pp-icon type="services" name="productivity" class="size-5"></pp-icon><span>Produtividade</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="habilidades">
          <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon><span>Habilidades</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="trocas" data-edit-only hidden>
          <pp-icon type="static" name="exchange" class="size-5"></pp-icon><span>Trocas</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="anunciar">
          <pp-icon type="sidebar" name="announce" class="size-5"></pp-icon><span>Anunciar</span>
        </button>
        <button type="button" class="pp-nav-item pp-shift-nav-item" data-shift-section="pagamentos">
          <pp-icon type="sidebarSettings" name="values" class="size-5"></pp-icon><span>Pagamentos</span>
        </button>
      </nav>
      <div class="pp-shift-panel">
        <div class="pp-shift-notice" id="shift-notice" hidden>
          <p role="status" data-shift-notice-text></p>
          <button type="button" class="pp-shift-notice__close" title="Fechar aviso" aria-label="Fechar aviso" data-shift-notice-close>
            <pp-icon type="appbar" name="modalClose" class="size-4"></pp-icon>
          </button>
        </div>
        <div data-shift-panel="informacoes">
          <section class="pp-shift-section">
            <h3>Configure o Setor, Tipo e Valor:</h3>
            <div class="pp-shift-box pp-shift-settings">
              <div class="pp-field">
                <label for="shift-sector" class="pp-select-label">Setor</label>
                <select id="shift-sector" name="sector" class="pp-select">
                  <option>Setor Omar Philips</option>
                  <option>Setor Pediatria Delicada II</option>
                </select>
              </div>
              <div class="pp-field">
                <label for="shift-type" class="pp-select-label">Tipo</label>
                <select id="shift-type" name="type" class="pp-select" data-color-select>
                  <option data-color="var(--pp-palette-primary-500)">CH Clínico</option>
                  <option data-color="var(--pp-palette-tertiary-500)">Plantão</option>
                  <option data-color="var(--pp-palette-secondary-500)">Noturno</option>
                  <option data-color="var(--pp-palette-green-500)">Fim de semana</option>
                </select>
              </div>
            </div>
          </section>
          <div class="pp-shift-split">
            <section class="pp-shift-section">
              <div class="pp-shift-section-heading">
                <h3>Informe a duração em dias e horas:</h3>
              </div>
              <div class="pp-shift-box pp-shift-duration">
                <label class="pp-field w-20"><span>Início</span><input id="shift-start-time" type="text" inputmode="numeric" autocomplete="off" maxlength="5" pattern="([01]\d|2[0-3]):[0-5]\d" placeholder="00:00" title="Horário em 24h, ex.: 07:00 ou 19:00" data-time-24h name="start-time" value="08:00" /></label>
                <label class="pp-field w-20"><span>Fim</span><input id="shift-end-time" type="text" inputmode="numeric" autocomplete="off" maxlength="5" pattern="([01]\d|2[0-3]):[0-5]\d" placeholder="00:00" title="Horário em 24h, ex.: 07:00 ou 19:00" data-time-24h name="end-time" value="17:30" /></label>
                <label class="pp-field w-18"><span>Duração</span><input id="shift-duration" value="09:30" readonly tabindex="-1" /></label>
                <label class="pp-field w-20"><span>Valor (R$)</span><input type="text" name="value" value="1250.00" /></label>
                <label class="pp-field w-34"><span>Data de início</span><input id="shift-date" type="date" name="date" /></label>
              </div>
            </section>
            <section class="pp-shift-section pp-shift-days">
              <div class="pp-shift-section-heading">
                <h3 id="shift-days-title">Dias da semana</h3>
                <label class="pp-check-field pp-shift-repeat-label"><span class="pp-check"><input id="shift-repeat" type="checkbox" name="repeat" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span> Repetir</label>
              </div>
              <fieldset id="shift-repeat-fields" class="pp-shift-box pp-shift-repeat" aria-labelledby="shift-days-title" disabled>
                <label class="pp-field w-34"><span>Repetir até</span><input type="date" name="repeat-until" data-date-min="#shift-date" /></label>
                <div class="pp-shift-weekdays" aria-label="Dias da semana">
                  <label title="Segunda-feira"><input type="checkbox" name="weekdays" value="1" aria-label="Segunda-feira" /><span>S</span></label>
                  <label title="Terça-feira"><input type="checkbox" name="weekdays" value="2" aria-label="Terça-feira" /><span>T</span></label>
                  <label title="Quarta-feira"><input type="checkbox" name="weekdays" value="3" aria-label="Quarta-feira" /><span>Q</span></label>
                  <label title="Quinta-feira"><input type="checkbox" name="weekdays" value="4" aria-label="Quinta-feira" /><span>Q</span></label>
                  <label title="Sexta-feira"><input type="checkbox" name="weekdays" value="5" aria-label="Sexta-feira" /><span>S</span></label>
                  <label title="Sábado"><input type="checkbox" name="weekdays" value="6" aria-label="Sábado" /><span>S</span></label>
                  <label title="Domingo"><input type="checkbox" name="weekdays" value="0" aria-label="Domingo" /><span>D</span></label>
                </div>
              </fieldset>
            </section>
          </div>
          <section class="pp-shift-section">
            <h3>Selecione o(s) profissional(is) para este plantão:</h3>
            <div class="pp-shift-box pp-shift-professionals">
              <div class="pp-shift-professional-row">
                <div class="pp-professional-field">
                <div class="pp-professional-actions" data-professional-for="shift-fixed-professional">
                  <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Habilidades do profissional fixo: abre a aba Habilidades" aria-label="Habilidades do profissional fixo (abre a aba Habilidades)" data-professional-skills-tab>
                      <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon>
                  </button>
                </div>
                <div class="pp-field">
                  <label for="shift-fixed-professional" class="pp-select-label">Profissional fixo</label>
                  <select id="shift-fixed-professional" name="fixed-professional" class="pp-select">
                    <option value="">Selecione um profissional</option>
                    <option>Alfonso Calzoni</option><option>Gretchen George</option><option>Alena Septimus</option>
                  </select>
                </div>
                <span class="pp-tooltip">
                  <button type="button" class="pp-tooltip__trigger" aria-label="Informações do profissional fixo" aria-describedby="shift-fixed-professional-tip">
                    <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                  </button>
                  <span role="tooltip" id="shift-fixed-professional-tip" class="pp-tooltip__bubble">Se houver, coloque o profissional fixo dessa escala.</span>
                </span>
                </div>
                <label class="pp-check-field"><span class="pp-check"><input type="checkbox" name="list-fixed" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span> Listar todos</label>
                <label class="pp-check-field"><span class="pp-check"><input type="checkbox" name="coverage" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span> Precisa de cobertura</label>
                <div class="pp-field pp-shift-situation">
                  <label for="shift-situation" class="pp-select-label">Situação</label>
                  <select id="shift-situation" name="situation" class="pp-select"><option>Designado</option><option>Pendente</option></select>
                </div>
              </div>
              <div class="pp-shift-professional-row">
                <div class="pp-professional-field">
                <div class="pp-professional-actions" data-professional-for="shift-professional">
                  <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Habilidades do profissional de plantão: abre a aba Habilidades" aria-label="Habilidades do profissional de plantão (abre a aba Habilidades)" data-professional-skills-tab>
                      <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon>
                  </button>
                </div>
                <div class="pp-field">
                  <label for="shift-professional" class="pp-select-label">Profissional de plantão</label>
                  <select id="shift-professional" name="shift-professional" class="pp-select">
                    <option value="">Selecione um profissional</option>
                    <option>Alfonso Calzoni</option><option>Gretchen George</option><option>Alena Septimus</option>
                  </select>
                </div>
                <span class="pp-tooltip">
                  <button type="button" class="pp-tooltip__trigger" aria-label="Informações do profissional de plantão" aria-describedby="shift-professional-tip">
                    <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                  </button>
                  <span role="tooltip" id="shift-professional-tip" class="pp-tooltip__bubble">Profissional que fará o plantão.</span>
                </span>
                </div>
                <label class="pp-check-field"><span class="pp-check"><input type="checkbox" name="list-professionals" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span> Listar todos</label>
              </div>
            </div>
          </section>
        </div>
        <div data-shift-panel="detalhes" hidden>
          <section class="pp-shift-section" data-edit-only hidden>
            <div class="pp-shift-section-heading">
              <h3>Registros de entrada e saída:</h3>
            </div>
            <div class="pp-shift-box pp-shift-duration">
              <label class="pp-field w-36"><span>Entrada (data)</span><input id="shift-checkin-date" type="date" name="checkin-date" /></label>
              <label class="pp-field w-32"><span>Entrada (hora)</span><input id="shift-checkin-time" type="text" inputmode="numeric" autocomplete="off" maxlength="5" pattern="([01]\d|2[0-3]):[0-5]\d" placeholder="00:00" title="Horário em 24h, ex.: 07:00 ou 19:00" data-time-24h name="checkin-time" /></label>
              <label class="pp-field w-36"><span>Saída (data)</span><input id="shift-checkout-date" type="date" name="checkout-date" data-date-min="#shift-checkin-date" /></label>
              <label class="pp-field w-32"><span>Saída (hora)</span><input id="shift-checkout-time" type="text" inputmode="numeric" autocomplete="off" maxlength="5" pattern="([01]\d|2[0-3]):[0-5]\d" placeholder="00:00" title="Horário em 24h, ex.: 07:00 ou 19:00" data-time-24h name="checkout-time" /></label>
              <button type="button" class="pp-btn pp-btn--outline py-2" data-shift-copy-times>
                <pp-icon type="tools" name="copy" class="size-5" data-copy-icon></pp-icon>
                <span data-copy-label>Copiar dados do plantão</span>
              </button>
            </div>
          </section>
          <section class="pp-shift-section" data-edit-only hidden>
            <h3>Observação do profissional (horários):</h3>
            <div class="pp-shift-box bg-white">
              <p id="shift-professional-comment" class="text-sm text-ink"></p>
            </div>
          </section>
          <div class="pp-shift-details">
            <section class="pp-shift-section">
              <h3><label for="shift-other-info">Outras informações:</label></h3>
              <div class="pp-shift-box">
                <textarea id="shift-other-info" name="other-info" rows="5" class="pp-textarea"
                  aria-describedby="shift-other-info-hint"></textarea>
                <p id="shift-other-info-hint" class="pp-shift-hint">
                  <pp-icon type="tools" name="eyeOpen" aria-hidden="true"></pp-icon>
                  Os profissionais também visualizam o conteúdo deste campo.
                </p>
              </div>
            </section>
            <section class="pp-shift-section">
              <h3><label for="shift-internal-note">Observação interna:</label></h3>
              <div class="pp-shift-box">
                <textarea id="shift-internal-note" name="internal-note" rows="5" class="pp-textarea"
                  aria-describedby="shift-internal-note-hint"></textarea>
                <p id="shift-internal-note-hint" class="pp-shift-hint">
                  <pp-icon type="tools" name="lock" aria-hidden="true"></pp-icon>
                  Apenas empresas e coordenadores visualizam o conteúdo deste campo.
                </p>
              </div>
            </section>
          </div>
        </div>

        <div data-shift-panel="produtividade" hidden>
          <section class="pp-shift-section">
            <h3 class="flex items-center gap-1">
              Opções de produtividade para o(s) profissional(is):
              <span class="pp-tooltip">
                <button type="button" class="pp-tooltip__trigger" aria-label="Mais informações" aria-describedby="shift-productivity-tip">
                  <pp-icon type="tools" name="info" class="size-4" aria-hidden="true"></pp-icon>
                </button>
                <span role="tooltip" id="shift-productivity-tip" class="pp-tooltip__bubble">As opções vêm do cadastro de produtividades nas configurações.</span>
              </span>
            </h3>
            <div class="pp-shift-box pp-shift-list">
              <label class="pp-shift-list-row">
                <span class="pp-check"><input type="checkbox" name="productivity-displacement" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                <span>01 - Deslocamento</span>
              </label>
              <div class="pp-shift-list-row">
                <label for="shift-productivity-exams">02 - Exames laudados</label>
                <label class="pp-field pp-shift-qty">
                  <span>Quantidade</span>
                  <input id="shift-productivity-exams" type="number" name="productivity-exams" min="0" step="1"
                    inputmode="numeric" placeholder="0" />
                </label>
              </div>
            </div>
          </section>
        </div>

        <div data-shift-panel="habilidades" hidden>
          <section class="pp-shift-section">
            <h3>Compare as habilidades dos profissionais:</h3>
            <div class="pp-shift-box pp-shift-list overflow-x-auto">
              <table class="pp-shift-table pp-shift-skills">
                <thead><tr data-skills-head></tr></thead>
                <tbody data-skills-body></tbody>
              </table>
              <p class="pp-shift-empty" data-skills-empty></p>
            </div>
          </section>
        </div>

        <div data-shift-panel="anunciar" hidden>
          <section class="pp-shift-section">
            <div class="mb-3 flex items-center gap-2">
              <label class="pp-shift-announce-toggle">
                <span class="pp-check"><input id="shift-announce" type="checkbox" name="announce" aria-describedby="shift-announce-hint" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                Permitir candidatura dos seguintes grupos de profissionais:
              </label>
              <span class="pp-tooltip">
                <button type="button" class="pp-tooltip__trigger" aria-label="Mais informações" aria-describedby="shift-announce-hint">
                  <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                </button>
                <span role="tooltip" id="shift-announce-hint" class="pp-tooltip__bubble">Somente os profissionais vinculados aos itens selecionados verão o plantão e poderão se candidatar à cobertura. Depois de anunciar, você pode enviar alertas para o celular deles pela tela de escalas.</span>
              </span>
            </div>
            <fieldset id="shift-announce-fields" class="p-0 pp-shift-announce" disabled>
              <legend class="sr-only">Grupos, locais e setores que podem se candidatar</legend>
              <div class="pp-field">
                <label for="shift-announce-search" class="pp-select-label">Buscar</label>
                <input id="shift-announce-search" type="search" placeholder="Digite o nome do grupo, local ou setor" />
              </div>
              <ul class="pp-shift-announce-list scrollbar-slim" id="shift-announce-list">
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="todos" data-announce-all class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Todos os profissionais</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="bloqueio-pagamentos" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Bloqueio - Pagamentos</span><span class="pp-shift-tag">Grupo</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="bloqueio-plantoes" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Bloqueio - Plantões</span><span class="pp-shift-tag">Grupo</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="coringas" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Coringas</span><span class="pp-shift-tag">Grupo</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="intervalo-interjornada" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Intervalo Interjornada</span><span class="pp-shift-tag">Grupo</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="web-check-in" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Web Check-In</span><span class="pp-shift-tag">Grupo</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="hmpp" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>HMPP - Hospital e Maternidade Pega Plantão</span><span
                      class="pp-shift-tag pp-shift-tag--local">Local</span></label></li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="setor-omar-philips" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Setor Omar Philips</span><span class="pp-shift-tag pp-shift-tag--setor">Setor</span></label>
                </li>
                <li><label><span class="pp-check"><input type="checkbox" name="announce-groups" value="setor-pediatria-delicada-ii" class="sr-only" /><pp-icon type="ui" name="check" stroke-width="3"></pp-icon></span>
                    <span>Setor Pediatria Delicada II</span><span
                      class="pp-shift-tag pp-shift-tag--setor">Setor</span></label></li>
              </ul>
              <p id="shift-announce-empty" class="pp-shift-empty" hidden>Nenhum grupo, local ou setor encontrado.</p>
            </fieldset>
          </section>
        </div>

        <div data-shift-panel="trocas" hidden>
          <section class="pp-shift-section">
            <h3>Trocas já feitas entre profissionais:</h3>
            <div class="pp-shift-box pp-shift-list overflow-x-auto">
              <table class="pp-shift-table">
                <thead>
                  <tr>
                    <th scope="col">Profissionais</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Data e hora do plantão<span class="block font-normal">Local - Setor</span></th>
                    <th scope="col">Status<span class="block font-normal">Resposta do profissional</span></th>
                    <th scope="col">Aprovação<span class="block font-normal">Resposta do coordenador</span></th>
                  </tr>
                </thead>
                <tbody></tbody>
              </table>
              <p class="pp-shift-empty">Sem histórico de trocas.</p>
            </div>
          </section>
        </div>

        <div data-shift-panel="historico" hidden>
          <section class="pp-shift-section">
            <h3>Histórico do plantão:</h3>
            <ol id="shift-history-list" class="pp-shift-history"></ol>
          </section>
        </div>

        <div data-shift-panel="pagamentos" hidden>
          <section class="pp-shift-section">
            <div class="pp-shift-section-heading">
              <h3>Configure o valor para este plantão:</h3>
              <button type="button" class="pp-btn pp-btn--outline py-2 -mt-2" data-shift-placeholder="Configurações de Valores">
                <pp-icon type="sidebarSettings" name="values" class="size-5"></pp-icon>Ir para Configurações de Valores
              </button>
            </div>
            <div class="pp-shift-box pp-shift-values mt-1">
              <div class="flex flex-row">
                <label class="pp-field w-26"><span>Valor (R$)</span><input id="shift-payment-value" type="text" aria-describedby="shift-payment-value-tip" /></label>
                <div class="pp-shift-stat"><span>Pago</span><strong id="shift-paid-total">R$ 0,00</strong></div>
                <span class="pp-tooltip pp-tooltip--start self-center">
                  <button type="button" class="pp-tooltip__trigger" aria-label="Mais informações" aria-describedby="shift-payment-value-tip">
                    <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                  </button>
                  <span role="tooltip" id="shift-payment-value-tip" class="pp-tooltip__bubble">Valor a ser pago pelo plantão na íntegra. É o mesmo campo Valor da aba Informações.</span>
                </span>
              </div>
              <div class="flex flex-row">
                <label class="pp-field w-30"><span>Configurado (R$)</span><input id="shift-configured-value" readonly tabindex="-1" /></label>
                <label class="pp-field w-30"><span>Bruto (R$)</span><input id="shift-gross-value" readonly tabindex="-1" /></label>
              </div>
            </div>
          </section>
          <section class="pp-shift-section">
            <div class="pp-shift-section-heading">
              <h3>Pagamentos</h3>
              <div class="pp-shift-paid -mt-2">
                <span id="shift-paid-label">Marcar como pago:</span>
                <span class="pp-tooltip pp-tooltip--end">
                  <button type="button" class="pp-tooltip__trigger" aria-label="Mais informações" aria-describedby="shift-paid-tip">
                    <pp-icon type="tools" name="info" class="size-5" aria-hidden="true"></pp-icon>
                  </button>
                  <span role="tooltip" id="shift-paid-tip" class="pp-tooltip__bubble">Marcado como pago, o saldo do plantão é zerado nos relatórios e as alterações podem ser bloqueadas. Lance antes os valores que foram pagos.</span>
                </span>
                <div class="pp-check-true-or-false py-0" role="radiogroup" aria-labelledby="shift-paid-label">
                  <label><input type="radio" name="paid" value="sim" class="sr-only"
                      aria-describedby="shift-paid-tip" /><span>Sim</span></label>
                  <label>
                    <input type="radio" name="paid" value="nao" class="sr-only" checked />
                    <span>Não</span>
                  </label>
                </div>
              </div>
            </div>
            <div class="pp-shift-box pp-shift-list overflow-x-auto mt-1">
              <table class="pp-shift-table pp-shift-payments">
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Pago (R$)</th>
                    <th scope="col">Tipo de lançamento / Observação</th>
                    <th scope="col"><span class="sr-only">Opções</span></th>
                  </tr>
                </thead>
                <tbody id="shift-payments-body"></tbody>
              </table>
              <p id="shift-payments-empty" class="pp-shift-empty">Nenhum pagamento lançado.</p>
            </div>
            <button type="button" class="pp-btn pp-btn--outline mt-3 w-full" data-shift-add-payment>
              <pp-icon type="tools" name="add" class="size-5"></pp-icon>Adicionar pagamento
            </button>
          </section>
        </div>
      </div>
    </div>
  </form>
</dialog>`;

if (!document.querySelector("#create-shift-modal")) {
  document.body.insertAdjacentHTML("beforeend", SHIFT_MODAL_HTML);
}

/* A página substitui: save(place, data) guarda os dados do modal para o card
   (place = { sector, key, ref, shift }) e redesenha; cardFor(place) devolve o
   card atualizado para receber o foco. */
const shiftModalHooks = {
  save() {},
  cardFor() {
    return null;
  },
};

const shiftModal = document.querySelector("#create-shift-modal");
const shiftForm = document.querySelector("#create-shift-form");
const shiftNotice = document.querySelector("#shift-notice");
const shiftDate = document.querySelector("#shift-date");
const shiftSector = document.querySelector("#shift-sector");
const shiftRepeat = document.querySelector("#shift-repeat");
const shiftRepeatFields = document.querySelector("#shift-repeat-fields");

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function selectShiftSection(section) {
  shiftModal.querySelectorAll("[data-shift-section]").forEach((button) => {
    if (button.dataset.shiftSection === section) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });
  shiftModal.querySelectorAll("[data-shift-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.shiftPanel !== section;
  });
  shiftModal.querySelector("[data-shift-history]").setAttribute("aria-pressed", String(section === "historico"));
  if (section === "habilidades") renderShiftSkills();
  if (section === "pagamentos") syncPaymentValues();
}

shiftModal.querySelectorAll("[data-shift-section]").forEach((button) => {
  button.addEventListener("click", () => selectShiftSection(button.dataset.shiftSection));
});
shiftModal.querySelector("[data-shift-close]").addEventListener("click", () => shiftModal.close());
shiftModal.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  event.preventDefault();
  shiftModal.close();
});
shiftRepeat.addEventListener("change", () => {
  shiftRepeatFields.disabled = !shiftRepeat.checked;
});

function updateShiftDuration() {
  const start = document.querySelector("#shift-start-time").value;
  const end = document.querySelector("#shift-end-time").value;
  const duration = document.querySelector("#shift-duration");
  const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!isTime(start) || !isTime(end)) {
    duration.value = "";
    return;
  }
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  const minutes = (endHour * 60 + endMinute - startHour * 60 - startMinute + 1440) % 1440;
  duration.value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

shiftForm.addEventListener("input", (event) => {
  if (event.target.id === "shift-start-time" || event.target.id === "shift-end-time") updateShiftDuration();
});
shiftModal.querySelector("[data-shift-reset]").addEventListener("click", () => {
  shiftForm.reset();
  syncSelects(shiftForm);
  shiftRepeatFields.disabled = true;
  updateShiftDuration();
  hideShiftNotice();
  resetShiftTabs();
});

/* Aviso dentro do modal: some sozinho após 6s (pausa com o mouse em cima ou
   com o foco no botão de fechar) e pode ser fechado pelo X. */
const shiftNoticeText = shiftNotice.querySelector("[data-shift-notice-text]");
const SHIFT_NOTICE_TIMEOUT = 6000;
let shiftNoticeTimer;

function hideShiftNotice() {
  clearTimeout(shiftNoticeTimer);
  shiftNotice.hidden = true;
}

function startShiftNoticeTimer() {
  clearTimeout(shiftNoticeTimer);
  if (!shiftNotice.hidden) shiftNoticeTimer = setTimeout(hideShiftNotice, SHIFT_NOTICE_TIMEOUT);
}

function showShiftNotice(message, tone) {
  shiftNotice.classList.toggle("pp-shift-notice--success", tone === "success");
  shiftNotice.hidden = false;
  shiftNoticeText.textContent = "";
  requestAnimationFrame(() => {
    shiftNoticeText.textContent = message;
  });
  startShiftNoticeTimer();
}

shiftNotice.addEventListener("pointerenter", () => clearTimeout(shiftNoticeTimer));
shiftNotice.addEventListener("pointerleave", startShiftNoticeTimer);
shiftNotice.addEventListener("focusin", () => clearTimeout(shiftNoticeTimer));
shiftNotice.addEventListener("focusout", startShiftNoticeTimer);
shiftNotice.querySelector("[data-shift-notice-close]").addEventListener("click", () => {
  hideShiftNotice();
  shiftForm.querySelector('[type="submit"]').focus();
});

/* "Atualizar plantão": guarda os dados do modal para o card editado, atualiza
   a escala, fecha o modal e mostra o toast verde do pp-app-header. */
let editingShift;
let shiftFocusAfterClose;

function collectShiftData() {
  const field = (selector) => shiftForm.querySelector(selector).value.trim();
  const checkin = field("#shift-checkin-time");
  const checkout = field("#shift-checkout-time");
  const base = editingShift.shift;
  return {
    name: field("#shift-professional"),
    fixedName: field("#shift-fixed-professional"),
    type: field("#shift-type"),
    situation: field("#shift-situation"),
    start: field("#shift-start-time"),
    end: field("#shift-end-time"),
    value: Number(shiftValue.value) || 0,
    checkin: checkin || undefined,
    checkout: checkout || undefined,
    status: checkin && checkout ? "done" : checkin ? "alert" : base.status,
    paid: shiftForm.querySelector('input[name="paid"]:checked')?.value === "sim",
    payments: Array.from(paymentsBody.querySelectorAll('tr[data-payment-state="saved"]')).map((row) =>
      JSON.parse(row.dataset.snapshot || "{}")
    ),
    form: serializeShiftForm(),
  };
}

/* Todos os campos com name do modal (inputs, selects, textareas, checkboxes
   e radios de todas as abas). Ficam de fora as linhas de pagamento (salvas à
   parte, com seu próprio estado) e campos calculados/só leitura. */
function shiftFormControls() {
  return Array.from(shiftForm.elements).filter(
    (element) =>
      element.name &&
      !element.name.startsWith("payment-") &&
      !element.readOnly &&
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
  );
}

function serializeShiftForm() {
  const state = {};
  shiftFormControls().forEach((element) => {
    if (element.type === "checkbox" || element.type === "radio") {
      state[element.name] ??= [];
      if (element.checked) state[element.name].push(element.value);
    } else {
      state[element.name] = element.value;
    }
  });
  return state;
}

function applyShiftForm(state) {
  if (!state) return;
  shiftFormControls().forEach((element) => {
    if (!(element.name in state)) return;
    const saved = state[element.name];
    if (element.type === "checkbox" || element.type === "radio") {
      element.checked = saved.includes(element.value);
    } else if (element instanceof HTMLSelectElement) {
      setSelectValue(element, saved);
    } else {
      element.value = saved;
    }
  });
  /* Estados que dependem dos campos: repetição, duração, anúncio e "Todos". */
  shiftRepeatFields.disabled = !shiftRepeat.checked;
  updateShiftDuration();
  syncAnnounce();
  syncAnnounceAll(announceList);
}

const paidConfirmModal = document.querySelector("#paid-confirm-modal");
let paidConfirmed = false;

paidConfirmModal.querySelector("[data-paid-confirm-accept]").addEventListener("click", () => {
  paidConfirmed = true;
  paidConfirmModal.close();
  shiftForm.requestSubmit();
});
paidConfirmModal.querySelectorAll("[data-paid-confirm-cancel]").forEach((button) =>
  button.addEventListener("click", () => paidConfirmModal.close())
);

shiftForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (shiftModal.dataset.mode !== "edit" || !editingShift) {
    showShiftNotice("A criação de plantões ainda não está disponível. Nenhum dado foi salvo.");
    return;
  }
  /* Marcar como pago (Sim) num plantão que ainda não estava pago pede
     confirmação antes de salvar (#paid-confirm-modal). */
  const markingPaid =
    shiftForm.querySelector('input[name="paid"]:checked')?.value === "sim" && !editingShift.shift.paid;
  if (markingPaid && !paidConfirmed) {
    paidConfirmModal.showModal();
    paidConfirmModal.querySelector("[data-paid-confirm-accept]").focus();
    return;
  }
  paidConfirmed = false;
  const saved = editingShift;
  shiftModalHooks.save(saved, collectShiftData());
  shiftFocusAfterClose = saved;
  shiftModal.close();
  showToast("Plantão atualizado com sucesso!");
});

shiftModal.addEventListener("close", () => {
  editingShift = undefined;
  /* O card antigo foi recriado: devolve o foco ao card atualizado. */
  if (shiftFocusAfterClose) {
    const saved = shiftFocusAfterClose;
    shiftFocusAfterClose = undefined;
    /* Depois da restauração de foco do próprio <dialog>. */
    setTimeout(() => shiftModalHooks.cardFor(saved)?.focus());
  }
});

/* --------------------------------------- modo "Alterar Plantão" (edição) */
const shiftTimeFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });

function setShiftMode(mode) {
  const edit = mode === "edit";
  shiftModal.dataset.mode = mode;
  shiftModal.querySelector("[data-shift-title]").textContent = edit ? "Alterar Plantão" : "Criar Plantão";
  shiftModal.querySelector("[data-shift-submit]").textContent = edit ? "Atualizar plantão" : "Salvar e criar plantão";
  shiftModal.querySelectorAll("[data-edit-only]").forEach((element) => (element.hidden = !edit));
  shiftModal.querySelectorAll("[data-create-only]").forEach((element) => (element.hidden = edit));
}

function prepareShiftForm(mode) {
  setShiftMode(mode);
  shiftForm.reset();
  shiftRepeatFields.disabled = true;
  hideShiftNotice();
  document.querySelector("#shift-professional-comment").textContent = "";
  document.querySelector("#shift-history-list").replaceChildren();
  setTimesCopied(false);
  resetShiftTabs();
}

function setSelectValue(select, value) {
  if (!Array.from(select.options).some((option) => option.value === value)) select.add(new Option(value));
  select.value = value;
}

function addDays(key, days) {
  const [year, month, day] = key.split("-").map(Number);
  return dateKey(new Date(year, month - 1, day + days));
}

function renderShiftHistory(shift, key, sector) {
  const [year, month, day] = key.split("-").map(Number);
  const created = new Date(year, month - 1, day - 30, 12, 5, 50);
  const confirmation = new Date(year, month - 1, day - 10, 15, 34, 42);
  const entries = [
    { when: confirmation, changes: [["Solicitação de confirmação", "Aguardando"]] },
    {
      when: created,
      changes: [
        ["Data", new Date(year, month - 1, day).toLocaleDateString("pt-BR")],
        ["Início", "19:00"],
        ["Duração", "12:00"],
        ["Anunciado", "Não"],
        ["Precisa de cobertura", "Não"],
        ["Profissional fixo", shift.name],
        ["Profissional de plantão", shift.name],
        ["Situação", "Designado"],
        ["Tipo", shift.type || "Plantão"],
        ["Valor", currency.format(shift.value ?? 1250)],
        ["Setor", sector],
        ["Solicitação de confirmação", "Não solicitado"],
        ["Status de pagamento", "Não pago"],
      ],
    },
  ];
  document.querySelector("#shift-history-list").replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      const title = document.createElement("p");
      title.className = "pp-shift-history__title";
      title.innerHTML = `<strong>Pega Plantão</strong> - ${shiftTimeFormat.format(entry.when).replace(",", " às")}`;
      const list = document.createElement("dl");
      entry.changes.forEach(([label, value]) => {
        const row = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = `${label}:`;
        const detail = document.createElement("dd");
        detail.textContent = value;
        row.append(term, detail);
        list.append(row);
      });
      item.append(title, list);
      return item;
    })
  );
}

/* Abre o "Alterar Plantão" para um plantão da página. shift: dados do card
   ({ name, start, end, situation, type?, value?, checkin?, checkout?,
   status?, comment?, paid?, payments?, form? }); place: { sector, key
   (AAAA-MM-DD), ref } identifica o card para shiftModalHooks. */
function openShiftEdit(shift, place) {
  if (!shift) return;
  const { sector, key } = place;
  prepareShiftForm("edit");
  editingShift = { ...place, shift };

  setSelectValue(shiftSector, sector);
  setSelectValue(document.querySelector("#shift-type"), shift.type || "Plantão");
  shiftDate.value = key;
  document.querySelector("#shift-start-time").value = shift.start;
  document.querySelector("#shift-end-time").value = shift.end;
  updateShiftDuration();
  shiftValue.value = String(shift.value ?? 1250);
  setSelectValue(document.querySelector("#shift-fixed-professional"), shift.fixedName || shift.name);
  setSelectValue(document.querySelector("#shift-professional"), shift.name);
  setSelectValue(document.querySelector("#shift-situation"), shift.situation);
  const paid = shiftForm.querySelector(`input[name="paid"][value="${shift.paid ? "sim" : "nao"}"]`);
  if (paid) paid.checked = true;

  document.querySelector("#shift-checkin-date").value = shift.checkin ? key : "";
  document.querySelector("#shift-checkin-time").value = shift.checkin || "";
  document.querySelector("#shift-checkout-date").value = shift.checkout ? addDays(key, 1) : "";
  document.querySelector("#shift-checkout-time").value = shift.checkout || "";
  document.querySelector("#shift-professional-comment").textContent =
    shift.comment || "O profissional não deixou um comentário.";
  renderShiftHistory(shift, key, sector);
  (shift.payments || []).forEach(restorePayment);
  applyShiftForm(shift.form);

  syncSelects(shiftForm);
  syncPaymentValues();
  selectShiftSection("informacoes");
  shiftModal.showModal();
}

shiftModal.querySelector("[data-shift-history]").addEventListener("click", (event) => {
  const showing = event.currentTarget.getAttribute("aria-pressed") === "true";
  selectShiftSection(showing ? "informacoes" : "historico");
});
/* "Copiar dados do plantão": depois de copiar, o botão (outline) fica verde com
   "Dados do plantão copiados"; volta ao normal ao mexer nos registros. */
const copyTimesButton = shiftModal.querySelector("[data-shift-copy-times]");
const copyTimesFields = ["#shift-checkin-date", "#shift-checkin-time", "#shift-checkout-date", "#shift-checkout-time"];

function setTimesCopied(copied) {
  copyTimesButton.classList.toggle("pp-btn--green", copied);
  copyTimesButton.querySelector("[data-copy-label]").textContent = copied
    ? "Dados do plantão copiados"
    : "Copiar dados do plantão";
  const icon = copyTimesButton.querySelector("[data-copy-icon]");
  icon.setAttribute("type", copied ? "tools" : "tools");
  icon.setAttribute("name", copied ? "save" : "copy");
  icon.setAttribute("monochrome", copied ? "true" : "false");
}

copyTimesFields.forEach((selector) => {
  document.querySelector(selector).addEventListener("input", () => setTimesCopied(false));
});

copyTimesButton.addEventListener("click", () => {
  setTimesCopied(true);
  const start = document.querySelector("#shift-start-time").value;
  const end = document.querySelector("#shift-end-time").value;
  document.querySelector("#shift-checkin-date").value = shiftDate.value;
  document.querySelector("#shift-checkin-time").value = start;
  document.querySelector("#shift-checkout-date").value =
    shiftDate.value && end && start && end <= start ? addDays(shiftDate.value, 1) : shiftDate.value;
  document.querySelector("#shift-checkout-time").value = end;
});
shiftModal.querySelector("[data-shift-delete]").addEventListener("click", () => {
  showShiftNotice("A exclusão de plantões ainda não está disponível. Nenhum dado foi alterado.");
});
/* ---------------------------------------------------- Cancelar agenda */
/* Diálogo pequeno por cima do "Alterar Plantão": mostra data/hora e
   local/setor do plantão, pede o motivo (obrigatório) e uma mensagem.
   "Criar solicitação" só avisa (sem backend) e volta ao plantão. */
const cancelModal = document.querySelector("#cancel-schedule-modal");
const cancelForm = cancelModal.querySelector("[data-cancel-schedule-form]");
const cancelReason = cancelForm.elements.reason;
const cancelError = cancelModal.querySelector("[data-cancel-schedule-error]");
const CANCEL_PLACE = "HMPP - Hospital e Maternidade Pega Plantão";

function cancelReasonTrigger() {
  return cancelReason.closest("[data-select]")?.querySelector("button.pp-select") ?? cancelReason;
}

function showCancelError(show) {
  cancelError.hidden = !show;
  const trigger = cancelReasonTrigger();
  if (show) trigger.setAttribute("aria-invalid", "true");
  else trigger.removeAttribute("aria-invalid");
}

shiftModal.querySelector("[data-shift-cancel-schedule]").addEventListener("click", () => {
  const name = document.querySelector("#shift-professional").value;
  cancelModal.querySelector("[data-cancel-schedule-of]").hidden = !name;
  cancelModal.querySelector("[data-cancel-schedule-name]").textContent = name;
  const start = document.querySelector("#shift-start-time").value;
  const end = document.querySelector("#shift-end-time").value;
  const date = shiftDate.value ? shiftDate.value.split("-").reverse().join("/") : "";
  cancelModal.querySelector("[data-cancel-schedule-when]").textContent =
    [date, start && end ? `${start} às ${end}` : start || end].filter(Boolean).join(" · ") || "—";
  cancelModal.querySelector("[data-cancel-schedule-place]").textContent =
    [CANCEL_PLACE, shiftSector.value].filter(Boolean).join(" – ");
  cancelForm.reset();
  syncSelects(cancelForm);
  showCancelError(false);
  cancelModal.showModal();
  cancelReasonTrigger().focus();
});
cancelModal.querySelectorAll("[data-cancel-schedule-close]").forEach((button) =>
  button.addEventListener("click", () => cancelModal.close())
);
cancelReason.addEventListener("change", () => {
  if (cancelReason.value) showCancelError(false);
});
cancelForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!cancelReason.value) {
    showCancelError(true);
    cancelReasonTrigger().focus();
    return;
  }
  const name = document.querySelector("#shift-professional").value;
  cancelModal.close();
  showToast(name ? `Solicitação de cancelamento criada para ${name}.` : "Solicitação de cancelamento criada.");
});

function fillSelect(select, values, keepFirst) {
  const first = keepFirst ? select.options[0] : null;
  select.replaceChildren(...(first ? [first] : []), ...values.map((value) => new Option(value)));
}

/* ------------------------------------------- abas extras do Criar Plantão */
const shiftValue = shiftForm.querySelector('input[name="value"]');
const paymentValue = document.querySelector("#shift-payment-value");
const paymentsBody = document.querySelector("#shift-payments-body");
const announceToggle = document.querySelector("#shift-announce");
const announceFields = document.querySelector("#shift-announce-fields");
const announceSearch = document.querySelector("#shift-announce-search");
const announceList = document.querySelector("#shift-announce-list");
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Habilidades de exemplo, só para ilustrar a comparação. */
const exampleSkills = {
  "Alfonso Calzoni": ["Suporte avançado de vida (ACLS)", "Intubação orotraqueal", "Plantão em UTI"],
  "Gretchen George": ["Suporte avançado de vida (ACLS)", "Atendimento pediátrico", "Ultrassonografia"],
  "Alena Septimus": ["Atendimento pediátrico", "Plantão em UTI", "Ultrassonografia"],
};

/* Tabela "Compare as habilidades": uma coluna por profissional (role + nome).
   O modal individual tem um fixo e um de plantão; o de edição em massa pode
   ter vários quando os plantões selecionados têm profissionais diferentes. */
function renderSkillsTable(container, columns, emptyText) {
  const cols = columns.flatMap(({ role, names }) => (names.length ? names.map((name) => ({ role, name })) : [{ role, name: "" }]));
  const head = container.querySelector("[data-skills-head]");
  const habilidade = document.createElement("th");
  habilidade.scope = "col";
  habilidade.textContent = "Habilidade";
  head.replaceChildren(
    habilidade,
    ...cols.map(({ role, name }) => {
      const th = document.createElement("th");
      th.scope = "col";
      const span = document.createElement("span");
      span.textContent = name || "Nenhum selecionado";
      th.append(role, span);
      return th;
    })
  );
  const skillsOf = (name) => exampleSkills[name] ?? [];
  const skills = [...new Set(cols.flatMap(({ name }) => skillsOf(name)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const mark = (has) =>
    has
      ? '<pp-icon type="ui" name="check" stroke-width="3" class="text-green-500" aria-hidden="true"></pp-icon><span class="sr-only">Possui</span>'
      : '<span aria-hidden="true">—</span><span class="sr-only">Não possui</span>';
  container.querySelector("[data-skills-body]").innerHTML = skills
    .map((skill) => `<tr><td>${skill}</td>${cols.map(({ name }) => `<td>${mark(skillsOf(name).includes(skill))}</td>`).join("")}</tr>`)
    .join("");
  const empty = container.querySelector("[data-skills-empty]");
  empty.hidden = skills.length > 0;
  empty.textContent = cols.some(({ name }) => name) ? "Os profissionais selecionados não têm habilidades cadastradas." : emptyText;
}

/* --------------------------- botão Habilidades ao lado dos profissionais */
/* Ao lado de "Profissional fixo" e "Profissional de plantão" (Alterar Plantão
   e edição em massa): o "i" é só um tooltip (pp-tooltip, no HTML) e o botão
   de Habilidades leva à aba Habilidades do modal. */
/* Delegado: os botões também ficam no modal de edição em massa
   (mass-shift-modal.js), inserido depois deste arquivo. */
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-professional-skills-tab]") : null;
  if (!button) return;
  const massModalEl = button.closest("#mass-shift-modal");
  if (massModalEl) selectMassSection("habilidades");
  else selectShiftSection("habilidades");
  (massModalEl || shiftModal).querySelector('[data-shift-section="habilidades"]')?.focus();
});

function renderShiftSkills() {
  const fixed = document.querySelector("#shift-fixed-professional").value;
  const onDuty = document.querySelector("#shift-professional").value;
  renderSkillsTable(
    shiftModal,
    [
      { role: "Profissional fixo", names: [fixed].filter(Boolean) },
      { role: "Profissional de plantão", names: [onDuty].filter(Boolean) },
    ],
    "Selecione o profissional fixo ou o profissional de plantão na aba Informações para comparar as habilidades."
  );
}

/* Setores de um local: os itens logo abaixo dele com a tag "Setor". */
function announceSectorsOf(placeItem) {
  const sectors = [];
  for (let next = placeItem.nextElementSibling; next?.querySelector(".pp-shift-tag--setor"); next = next.nextElementSibling) {
    sectors.push(next.querySelector("input"));
  }
  return sectors;
}

const announcePlaceItems = (list) =>
  [...list.querySelectorAll("li")].filter((item) => item.querySelector(".pp-shift-tag--local"));

/* Um local com setores acompanha os setores: marcado com todos, pela metade
   com alguns (ou com setores "Diferentes" na edição em massa). */
function syncAnnouncePlaces(list) {
  announcePlaceItems(list).forEach((item) => {
    const sectors = announceSectorsOf(item);
    if (!sectors.length) return;
    const place = item.querySelector("input");
    const checked = sectors.filter((sector) => sector.checked && !sector.indeterminate).length;
    place.checked = checked === sectors.length;
    place.indeterminate = !place.checked && (checked > 0 || sectors.some((sector) => sector.indeterminate));
  });
}

/* "Todos os profissionais" acompanha os itens: marcado com todos, pela metade
   com alguns (ou com itens "Diferentes" na edição em massa). Marcado, trava os
   demais itens (como no app atual): para escolher só alguns, desmarque-o. */
function syncAnnounceAll(list) {
  syncAnnouncePlaces(list);
  const items = [...list.querySelectorAll("input:not([data-announce-all])")];
  const all = list.querySelector("[data-announce-all]");
  const checked = items.filter((item) => item.checked && !item.indeterminate).length;
  all.checked = checked === items.length;
  all.indeterminate = !all.checked && (checked > 0 || items.some((item) => item.indeterminate));
  items.forEach((item) => {
    item.disabled = all.checked;
  });
  if (list === announceList) syncAnnounceNav();
}

/* Aba "Anunciar": com o anúncio ligado e itens marcados, vira "Anunciado (x)"
   com um ponto pulsando ao lado (data-announced, no CSS),
   x = itens marcados na lista ("Todos os profissionais" e locais marcados pela
   metade não contam). */
function syncAnnounceNav() {
  const tab = shiftModal.querySelector('[data-shift-section="anunciar"]');
  const label = tab?.querySelector(":scope > span");
  if (!label) return;
  const count = [...announceList.querySelectorAll("input:not([data-announce-all])")].filter(
    (input) => input.checked && !input.indeterminate
  ).length;
  const announced = announceToggle.checked && count > 0;
  label.textContent = announced ? `Anunciado (${count})` : "Anunciar";
  tab.toggleAttribute("data-announced", announced);
}

function onAnnounceListChange(list, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const all = list.querySelector("[data-announce-all]");
  if (input === all) {
    list.querySelectorAll("input:not([data-announce-all])").forEach((item) => {
      item.checked = all.checked;
      item.indeterminate = false;
    });
  } else if (input.closest("li")?.querySelector(".pp-shift-tag--local")) {
    /* Marcar (ou desmarcar) um local vale para todos os setores dele. */
    announceSectorsOf(input.closest("li")).forEach((sector) => {
      sector.checked = input.checked;
      sector.indeterminate = false;
    });
  }
  syncAnnounceAll(list);
}

function filterAnnounceList(list, search, empty) {
  const term = search.value.trim().toLocaleLowerCase("pt-BR");
  let visible = 0;
  list.querySelectorAll("li").forEach((item) => {
    const match = !term || item.textContent.toLocaleLowerCase("pt-BR").includes(term);
    item.hidden = !match;
    if (match) visible += 1;
  });
  empty.hidden = visible > 0;
}

function syncAnnounce() {
  announceFields.disabled = !announceToggle.checked;
  syncAnnounceNav();
}

function filterAnnounce() {
  filterAnnounceList(announceList, announceSearch, document.querySelector("#shift-announce-empty"));
}

announceToggle.addEventListener("change", syncAnnounce);
announceSearch.addEventListener("input", filterAnnounce);
announceList.addEventListener("change", (event) => onAnnounceListChange(announceList, event));

/* Só pagamentos salvos entram no total "Pago". */
function parsePaymentValue(value) {
  return Number(String(value).trim().replace(",", ".")) || 0;
}

function paymentsTotal() {
  return Array.from(paymentsBody.querySelectorAll('tr[data-payment-state="saved"]')).reduce(
    (sum, row) => sum + parsePaymentValue(row.dataset.savedValue),
    0
  );
}

function syncPaymentValues() {
  const value = Number(shiftValue.value) || 0;
  if (document.activeElement !== paymentValue) paymentValue.value = shiftValue.value;
  document.querySelector("#shift-configured-value").value = decimal.format(Number(shiftValue.defaultValue) || 0);
  document.querySelector("#shift-gross-value").value = decimal.format(value * 1.2);
  document.querySelector("#shift-paid-total").textContent = currency.format(paymentsTotal());
  document.querySelector("#shift-payments-empty").hidden = paymentsBody.children.length > 0;
}

paymentValue.addEventListener("input", () => {
  shiftValue.value = paymentValue.value;
  syncPaymentValues();
});
shiftValue.addEventListener("input", syncPaymentValues);

let paymentId = 0;
function addPayment() {
  paymentId += 1;
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input type="date" name="payment-date" class="pp-input w-52" value="${iso}" aria-label="Data do pagamento ${paymentId}" /></td>
    <td><input type="text" name="payment-value" class="pp-input w-52" placeholder="${shiftValue.value}" aria-label="Valor pago ${paymentId}" /></td>
    <td><input type="text" name="payment-note" class="pp-input w-full" placeholder="Observação" aria-label="Observação do pagamento ${paymentId}" /></td>
    <td><div class="pp-shift-row-actions"></div></td>`;
  row.dataset.paymentId = paymentId;
  paymentsBody.append(row);
  setPaymentState(row, "new");
  syncPaymentValues();
  row.querySelector('input[name="payment-value"]').focus();
}

/* Estados da linha de pagamento:
   new/editing → campos editáveis, botões Cancelar + Salvar;
   saved       → campos só leitura, botões Remover + Editar. */
const paymentFields = ["payment-date", "payment-value", "payment-note"];

function paymentActionsHtml(state, id) {
  if (state === "saved") {
    return `
      <button type="button" class="pp-btn pp-btn--red pp-btn--outline pp-btn--icon" title="Remover pagamento" aria-label="Remover pagamento ${id}" data-remove-payment>
        <pp-icon type="tools" name="delete" class="size-5"></pp-icon>
      </button>
      <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Editar pagamento" aria-label="Editar pagamento ${id}" data-edit-payment>
        <pp-icon type="tools" name="edit" class="size-5"></pp-icon>
      </button>`;
  }
  return `
    <button type="button" class="pp-btn pp-btn--gray pp-btn--outline pp-btn--icon" title="Cancelar" aria-label="Cancelar ${state === "new" ? "novo pagamento" : "edição do pagamento"} ${id}" data-cancel-payment>
      <pp-icon type="tools" name="cancel" class="size-5"></pp-icon>
    </button>
    <button type="button" class="pp-btn pp-btn--primary" title="Salvar" aria-label="Salvar pagamento ${id}" data-save-payment>
      <pp-icon type="tools" name="save" monochrome="true" class="size-5"></pp-icon> Salvar
    </button>`;
}

function setPaymentState(row, state) {
  row.dataset.paymentState = state;
  const readonly = state === "saved";
  paymentFields.forEach((name) => {
    const input = row.querySelector(`[name="${name}"]`);
    input.readOnly = readonly;
    input.tabIndex = readonly ? -1 : 0;
  });
  row.querySelector(".pp-shift-row-actions").innerHTML = paymentActionsHtml(state, row.dataset.paymentId);
}

function paymentSnapshot(row) {
  return Object.fromEntries(paymentFields.map((name) => [name, row.querySelector(`[name="${name}"]`).value]));
}

/* Recria uma linha já salva (ao reabrir um plantão atualizado). */
function restorePayment(payment) {
  paymentId += 1;
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input type="date" name="payment-date" class="pp-input w-52" aria-label="Data do pagamento ${paymentId}" /></td>
    <td><input type="text" name="payment-value" class="pp-input w-52" aria-label="Valor pago ${paymentId}" /></td>
    <td><input type="text" name="payment-note" class="pp-input w-full" placeholder="Observação" aria-label="Observação do pagamento ${paymentId}" /></td>
    <td><div class="pp-shift-row-actions"></div></td>`;
  row.dataset.paymentId = paymentId;
  paymentFields.forEach((name) => {
    row.querySelector(`[name="${name}"]`).value = payment[name] ?? "";
  });
  row.dataset.savedValue = payment["payment-value"] ?? "";
  row.dataset.snapshot = JSON.stringify(payment);
  paymentsBody.append(row);
  setPaymentState(row, "saved");
}

function savePayment(row) {
  const date = row.querySelector('[name="payment-date"]');
  const value = row.querySelector('[name="payment-value"]');
  date.required = true;
  if (!date.reportValidity()) return;
  if (!value.value.trim()) value.value = value.placeholder;
  const wasNew = row.dataset.paymentState === "new";
  row.dataset.savedValue = value.value;
  row.dataset.snapshot = JSON.stringify(paymentSnapshot(row));
  setPaymentState(row, "saved");
  syncPaymentValues();
  showShiftNotice(wasNew ? "Pagamento salvo." : "Pagamento atualizado.", "success");
  row.querySelector("[data-edit-payment]").focus();
}

function editPayment(row) {
  setPaymentState(row, "editing");
  row.querySelector('[name="payment-value"]').focus();
}

function cancelPayment(row) {
  if (row.dataset.paymentState === "new") {
    row.remove();
    syncPaymentValues();
    shiftModal.querySelector("[data-shift-add-payment]").focus();
    return;
  }
  const snapshot = JSON.parse(row.dataset.snapshot || "{}");
  paymentFields.forEach((name) => {
    row.querySelector(`[name="${name}"]`).value = snapshot[name] ?? "";
  });
  setPaymentState(row, "saved");
  row.querySelector("[data-edit-payment]").focus();
}

shiftModal.querySelector("[data-shift-add-payment]").addEventListener("click", addPayment);
paymentsBody.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const row = event.target.closest("tr");
  if (!row) return;
  if (event.target.closest("[data-save-payment]")) savePayment(row);
  else if (event.target.closest("[data-edit-payment]")) editPayment(row);
  else if (event.target.closest("[data-cancel-payment]")) cancelPayment(row);
  else if (event.target.closest("[data-remove-payment]")) {
    row.remove();
    syncPaymentValues();
    shiftModal.querySelector("[data-shift-add-payment]").focus();
  }
});
/* Enter num campo salva a linha; Esc cancela a edição (sem fechar o modal). */
paymentsBody.addEventListener("keydown", (event) => {
  if (!(event.target instanceof HTMLInputElement)) return;
  const row = event.target.closest("tr");
  if (!row || row.dataset.paymentState === "saved") return;
  if (event.key === "Enter") {
    event.preventDefault();
    savePayment(row);
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    cancelPayment(row);
  }
});
paymentsBody.addEventListener("input", syncPaymentValues);
shiftModal.querySelector("[data-shift-placeholder]").addEventListener("click", (event) => {
  showToast(`${event.currentTarget.dataset.shiftPlaceholder} — em construção.`);
});

function resetShiftTabs() {
  paymentsBody.replaceChildren();
  announceList.querySelectorAll("input").forEach((input) => {
    input.indeterminate = false;
  });
  syncAnnounceAll(announceList);
  announceSearch.value = "";
  filterAnnounce();
  syncAnnounce();
  renderShiftSkills();
  syncPaymentValues();
}


/* Abre o "Criar Plantão" já com a data (AAAA-MM-DD) e o setor do "+". */
function openShiftCreate(key, sector) {
  prepareShiftForm("create");
  shiftDate.value = key;
  setSelectValue(shiftSector, sector);
  syncSelects(shiftForm);
  selectShiftSection("informacoes");
  shiftModal.showModal();
}
