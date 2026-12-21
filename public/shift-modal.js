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
      <button type="submit" class="pp-btn py-1.75">
        <pp-icon type="ui" name="circleCheck" class="size-5"></pp-icon>Criar solicitação
      </button>
    </div>
  </form>
</dialog>

<!-- Apagar plantão: confirmação (menu do botão direito no card ou botão
     "Apagar plantão" do "Alterar Plantão"). -->
<dialog id="delete-shift-modal" class="pp-modal pp-confirm-modal" aria-labelledby="delete-shift-title" aria-describedby="delete-shift-desc">
  <form method="dialog" class="pp-modal__layout" data-delete-shift-form>
    <div class="pp-modal__header">
      <h2 id="delete-shift-title" class="pp-confirm-modal__title">
        <pp-icon type="tools" name="delete" class="size-7" aria-hidden="true"></pp-icon>Apagar plantão
      </h2>
      <button type="button" class="pp-modal__close" aria-label="Fechar" data-delete-shift-close>
        <pp-icon type="appbar" name="modalClose" class="size-6"></pp-icon>
      </button>
    </div>
    <div class="pp-confirm-modal__body" id="delete-shift-desc">
      <p class="pp-confirm-modal__heading">Apagar o plantão <span data-delete-shift-who></span>?</p>
      <p data-delete-shift-when></p>
      <p>O plantão sai da escala e não pode ser recuperado.</p>
    </div>
    <div class="pp-modal__footer gap-2.5">
      <button type="button" class="pp-btn pp-btn--secondary pp-btn--outline" data-delete-shift-close autofocus>
        <pp-icon type="tools" name="cancel" tone="solid" color="currentColor" class="size-5"></pp-icon>Cancelar
      </button>
      <button type="submit" class="pp-btn pp-btn--red py-1.75" value="apagar">
        <pp-icon type="tools" name="delete" monochrome="true" class="size-5"></pp-icon>Apagar plantão
      </button>
    </div>
  </form>
</dialog>

<!-- Menu do botão direito nos cards de plantão (Escala Semanal e Mensal):
     Anunciar, Cancelar agenda (se ativo nas Preferências) e Apagar plantão.
     Posição fixa no ponteiro (ou abaixo do card, pelo teclado). -->
<div class="pp-dialog-menu pp-shift-menu" role="menu" aria-labelledby="shift-menu-title" tabindex="-1" hidden data-shift-menu>
  <div class="pp-shift-menu__head">
    <span id="shift-menu-title" class="pp-shift-menu__title" data-shift-menu-title></span>
    <span class="pp-shift-menu__sub" data-shift-menu-sub></span>
  </div>
  <button type="button" role="menuitem" class="pp-shift-menu__item" data-shift-menu-action="anunciar">
    <pp-icon type="sidebar" name="announce" tone="solid" color="custom" aria-hidden="true"></pp-icon><span data-shift-menu-announce>Anunciar</span>
  </button>
  <button type="button" role="menuitem" class="pp-shift-menu__item" data-shift-menu-action="cancelar">
    <pp-icon type="services" name="exit" tone="solid" color="custom" aria-hidden="true"></pp-icon>Cancelar agenda
  </button>
  <button type="button" role="menuitem" class="pp-shift-menu__item pp-shift-menu__item--danger" data-shift-menu-action="apagar">
    <pp-icon type="tools" name="delete" tone="solid" color="currentColor" aria-hidden="true"></pp-icon>Apagar plantão
  </button>
</div>

<dialog id="create-shift-modal" class="pp-modal pp-shift-modal" aria-labelledby="create-shift-title">
  <form id="create-shift-form" class="pp-modal__layout">
    <div class="pp-modal__header pp-shift-header">
      <div class="pp-shift-title-group">
        <h2 id="create-shift-title" class="pp-shift-title font-red-hat-display">
          <pp-icon type="services" name="duty" class="size-8"></pp-icon>
          <span data-shift-title>Criar Plantão</span>
        </h2>
        <span class="pp-tooltip">
          <button type="button" class="pp-shift-history-btn" aria-pressed="false" data-shift-history data-edit-only hidden>
            <pp-icon type="tools" name="history" class="size-5"></pp-icon>
            <span>Histórico de alterações</span>
          </button>
          <span class="pp-tooltip__bubble" aria-hidden="true">Histórico</span>
        </span>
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
        <button type="button" class="pp-btn pp-btn--md pp-btn--secondary pp-btn--outline pp-btn--icon" title="Cancelar agenda" aria-label="Cancelar agenda" data-shift-cancel-schedule data-edit-only hidden>
          <pp-icon type="services" name="exit" class="size-5" tone="solid" color="secondary"></pp-icon>
        </button>
        <button type="button" class="pp-btn pp-btn--md pp-btn--secondary pp-btn--outline" title="Limpar campos" aria-label="Limpar campos" data-shift-reset data-create-only>
          <pp-icon type="tools" name="clear" class="size-5" tone="solid" color="secondary"></pp-icon><span>Limpar campos</span>
        </button>
        <button type="button" class="pp-btn pp-btn--md pp-btn--red pp-btn--outline pp-btn--icon" title="Apagar plantão" aria-label="Apagar plantão" data-shift-delete data-edit-only hidden>
          <pp-icon type="tools" name="delete" class="size-5"></pp-icon>
        </button>
        <button type="submit" class="pp-btn pp-btn--md py-4.5">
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
                  <select id="shift-situation" name="situation" class="pp-select">
                    <option>Designado</option><option>Pendente</option><option>Falta justificada</option><option>Falta não justificada</option>
                    <option>Feriado</option><option>Férias</option><option>Folga</option><option>Licença</option><option>Trocado</option>
                  </select>
                </div>
              </div>
              <div class="pp-shift-professional-row">
                <div class="pp-professional-field">
                <div class="pp-professional-actions" data-professional-for="shift-professional">
                  <button type="button" class="pp-btn pp-btn--outline pp-btn--icon" title="Habilidades do profissional de plantão: abre a aba Habilidades" aria-label="Habilidades do profissional de plantão (abre a aba Habilidades)" data-professional-skills-tab>
                      <pp-icon type="modalProfessionals" name="ability" class="size-5"></pp-icon>
                  </button>
                </div>
                <div class="pp-field" data-shift-professional-field>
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
              <button type="button" class="pp-btn pp-btn--outline py-1.75" data-shift-copy-times>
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
            <ol id="shift-history-list" class="pp-timeline" aria-label="Alterações do plantão, da mais recente à mais antiga"></ol>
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
  /* Rotas do modal (URL): findShift(place) devolve o plantão de um endereço
     /plantao/… (ou undefined) e já mostra a semana/mês dele na página;
     routeFor(place) e parseRoute(segmentos) trocam o formato padrão do
     endereço (a Busca usa /plantao/<id>). */
  findShift() {
    return undefined;
  },
  routeFor: null,
  parseRoute: null,
  /* remove(place): apaga o plantão e redesenha (Apagar plantão). */
  remove: null,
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
  if (shiftModal.open) syncShiftRoute("replace");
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

/* Profissional de plantão x situação (como no Alterar Plantão atual):
   - Sem "Precisa de cobertura", o profissional de plantão é o próprio
     profissional fixo: o campo fica bloqueado e acompanha o fixo.
   - "Precisa de cobertura" libera o campo (vazio, para escolher quem cobre).
   - Com a situação Designado (e um fixo escolhido) não há cobertura: a caixa
     fica desabilitada e desmarcada.
   - Faltas e Trocado marcam "Precisa de cobertura" e limpam o campo; as
     demais ausências (feriado, férias, folga, licença) deixam a caixa livre. */
const SITUATIONS_NEED_COVERAGE = ["Falta justificada", "Falta não justificada", "Trocado"];
const shiftSituation = document.querySelector("#shift-situation");
const shiftFixedProfessional = document.querySelector("#shift-fixed-professional");
const shiftProfessional = document.querySelector("#shift-professional");
const shiftCoverage = shiftForm.querySelector('input[name="coverage"]');
const shiftListProfessionals = shiftForm.querySelector('input[name="list-professionals"]');

function syncShiftProfessionalLock() {
  const designated = shiftSituation.value === "Designado" && Boolean(shiftFixedProfessional.value);
  if (designated) shiftCoverage.checked = false;
  shiftCoverage.disabled = designated;
  const locked = !shiftCoverage.checked;
  if (locked) setSelectValue(shiftProfessional, shiftFixedProfessional.value);
  shiftProfessional.disabled = locked;
  shiftListProfessionals.disabled = locked;
  shiftForm.querySelector("[data-shift-professional-field]").title = locked
    ? "Igual ao profissional fixo. Marque “Precisa de cobertura” para escolher outro profissional."
    : "";
  syncSelects(shiftProfessional.closest(".pp-shift-professionals"));
}

shiftSituation.addEventListener("change", () => {
  if (SITUATIONS_NEED_COVERAGE.includes(shiftSituation.value)) {
    shiftCoverage.checked = true;
    setSelectValue(shiftProfessional, "");
  }
  syncShiftProfessionalLock();
});
shiftCoverage.addEventListener("change", () => {
  if (shiftCoverage.checked) setSelectValue(shiftProfessional, "");
  syncShiftProfessionalLock();
});
shiftFixedProfessional.addEventListener("change", syncShiftProfessionalLock);

/* Ao abrir: plantão com alguém cobrindo (plantão ≠ fixo, ou sem fixo) já
   abre com "Precisa de cobertura" marcada, sem mudar os dados. */
function initShiftProfessionalLock(saved) {
  if (!saved || !("coverage" in saved)) {
    const fixed = shiftFixedProfessional.value;
    const onDuty = shiftProfessional.value;
    shiftCoverage.checked = !fixed ? Boolean(onDuty) || shiftSituation.value !== "Designado" : Boolean(onDuty) && onDuty !== fixed;
  }
  syncShiftProfessionalLock();
}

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
    /* Setor e data escolhidos: se forem outros, a página move o plantão
       (shiftModalHooks.save devolve o novo lugar). */
    sector: shiftSector.value,
    date: shiftDate.value,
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
    history: recordShiftHistory(base.history, {
      title: "Plantão alterado",
      changes: editingShift.snapshot ? diffShiftForm(editingShift.snapshot, describeShiftForm()) : [],
    }),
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
  const data = collectShiftData();
  /* A página devolve onde o plantão ficou (outro setor ou data = movido). */
  const place = shiftModalHooks.save(saved, data) || saved;
  const moved = place.sector !== saved.sector || place.key !== saved.key;
  shiftFocusAfterClose = place;
  shiftModal.close();
  showToast(
    moved
      ? `Plantão movido para ${place.sector}${place.key !== saved.key ? `, ${place.key.split("-").reverse().join("/")}` : ""}.`
      : "Plantão atualizado com sucesso!"
  );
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

/* --------------------------------------- registro de alterações (histórico)
   Ao abrir o "Alterar Plantão" o modal guarda um retrato legível de todos os
   campos (aba, rótulo e valor como aparece na tela). Ao salvar, compara com o
   retrato novo e grava um registro no histórico do plantão (shift.history,
   salvo junto com os dados pela página): o que mudou em cada aba, antes →
   depois, quem e quando. A edição em massa grava o mesmo tipo de registro
   (mass-shift-modal.js, com recordShiftHistory). */
const HISTORY_IGNORED_FIELDS = new Set(["list-fixed", "list-professionals"]);
const HISTORY_EMPTY = "—";

/* Texto visível de um elemento, sem ícones (pp-icon/svg trazem metadados). */
function plainText(element) {
  if (!element) return "";
  const copy = element.cloneNode(true);
  copy.querySelectorAll("pp-icon, svg, [aria-hidden='true'], [hidden]").forEach((node) => node.remove());
  return copy.textContent.replace(/\s+/g, " ").trim();
}

function historyTabName(element) {
  const panel = element.closest("[data-shift-panel]")?.dataset.shiftPanel;
  if (!panel || panel === "historico") return null;
  return plainText(shiftModal.querySelector(`[data-shift-section="${panel}"]`)) || panel;
}

const cleanLabel = (text) => text.replace(/\s+/g, " ").replace(/[:*]\s*$/, "").trim();

/* Rótulo de um campo do modal pelo name: label[for], label em volta,
   legenda do grupo ou título da seção. */
function shiftFieldLabel(name) {
  const elements = Array.from(shiftForm.elements).filter((element) => element.name === name);
  const [first] = elements;
  if (!first) return name;
  const own = first.id && shiftForm.querySelector(`label[for="${CSS.escape(first.id)}"]`);
  const group = elements.length > 1 || first.type === "radio";
  const legend = first.closest("fieldset")?.querySelector("legend");
  const heading = first.closest("section")?.querySelector("h3, h4");
  const text =
    (!group && plainText(own)) ||
    (!group && plainText(first.closest("label"))) ||
    (!group && first.getAttribute("aria-label")) ||
    plainText(legend) ||
    first.closest("[role=group]")?.getAttribute("aria-label") ||
    plainText(heading) ||
    name;
  return cleanLabel(text);
}

function optionLabel(input) {
  return cleanLabel(plainText(input.closest("label")) || input.getAttribute("aria-label") || input.value);
}

function displayValue(elements) {
  const [first] = elements;
  if (first instanceof HTMLSelectElement) return first.value ? first.selectedOptions[0]?.textContent.trim() || first.value : HISTORY_EMPTY;
  if (first.type === "radio") {
    const checked = elements.find((element) => element.checked);
    return checked ? optionLabel(checked) : HISTORY_EMPTY;
  }
  if (first.type === "checkbox") {
    if (elements.length === 1) return first.checked ? "Sim" : "Não";
    const checked = elements.filter((element) => element.checked).map(optionLabel);
    return checked.length ? checked.join(", ") : "Nenhum";
  }
  const value = first.value.trim();
  if (!value) return HISTORY_EMPTY;
  if (first.type === "date") return value.split("-").reverse().join("/");
  return value;
}

/* Retrato legível do formulário: name → { tab, label, value }. */
function describeShiftForm() {
  const byName = new Map();
  for (const element of shiftFormControls()) {
    if (HISTORY_IGNORED_FIELDS.has(element.name) || element.type === "search") continue;
    if (!byName.has(element.name)) byName.set(element.name, []);
    byName.get(element.name).push(element);
  }
  const snapshot = new Map();
  for (const [name, elements] of byName) {
    const tab = historyTabName(elements[0]);
    if (!tab) continue;
    let value = displayValue(elements);
    if (name === "value" && value !== HISTORY_EMPTY && !Number.isNaN(Number(value.replace(",", ".")))) {
      value = currency.format(Number(value.replace(",", ".")));
    }
    snapshot.set(name, { tab, label: shiftFieldLabel(name), value });
  }
  const payments = paymentsBody.querySelectorAll('tr[data-payment-state="saved"]').length;
  const paymentsTab = plainText(shiftModal.querySelector('[data-shift-section="pagamentos"]')) || "Pagamentos";
  snapshot.set("__payments", { tab: paymentsTab, label: "Pagamentos lançados", value: String(payments) });
  return snapshot;
}

function diffShiftForm(before, after) {
  const changes = [];
  for (const [name, now] of after) {
    const was = before.get(name);
    if (!was || was.value === now.value) continue;
    changes.push({ tab: now.tab, label: now.label, before: was.value, after: now.value });
  }
  return changes;
}

/* Novo registro no início do histórico do plantão (quem salva é a
   coordenação; data/hora em ISO para sobreviver a cópias dos dados). */
function recordShiftHistory(history, { title, changes, kind = "edit" }) {
  if (!changes.length) return history || [];
  return [{ kind, title, author: "Você", when: new Date().toISOString(), changes }, ...(history || [])];
}

/* ------------------------------------------- estado visual dos cartões
   Usado pela semanal e pela mensal (.pp-weekly-shift):
   - borda esquerda: verde (preenchido), vermelha (furo: sem profissional de
     plantão) ou terciária (anunciado: "Anunciar" marcado; vale mais que o
     furo, porque o anúncio já é a resposta a ele);
   - sublinhado do horário (.pp-weekly-time): a cor do Tipo do plantão
     (data-color da opção em #shift-type). */
function shiftCardState(shift) {
  if (shift.form?.announce?.length) return "anunciado";
  if (!shift.name) return "furo";
  return "preenchido";
}

function shiftTypeColor(type) {
  const options = document.querySelector("#shift-type")?.options || [];
  return Array.from(options).find((option) => option.value === (type || "Plantão"))?.dataset.color;
}

function decorateShiftCard(card, shift) {
  card.dataset.shiftState = shiftCardState(shift);
  const color = shiftTypeColor(shift.type);
  if (color) card.style.setProperty("--pp-shift-type-color", color);
}

/* Histórico do plantão: linha do tempo, do mais recente ao mais antigo.
   Cada registro é um cartão com o que aconteceu, quem fez, quando (data e
   "há N dias") e os campos alterados (antes → depois). A criação guarda os
   dados iniciais num "Ver dados iniciais" recolhido. Dados de exemplo,
   montados a partir do plantão aberto. */
const historyRelativeFormat = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

function historyRelative(when) {
  const days = Math.round((when - new Date()) / 86400000);
  if (Math.abs(days) < 1) return "hoje";
  if (Math.abs(days) < 31) return historyRelativeFormat.format(days, "day");
  return historyRelativeFormat.format(Math.round(days / 30), "month");
}

function renderShiftHistory(shift, key, sector) {
  const [year, month, day] = key.split("-").map(Number);
  const at = (offset, hours, minutes) => new Date(year, month - 1, day + offset, hours, minutes);
  const name = shift.name || "Sem responsável";
  const current = shift.value ?? 1250;
  const value = currency.format(current);
  const firstValue = currency.format(current === 1250 ? 1180 : 1250);
  const entries = [
    {
      kind: "request",
      title: "Confirmação solicitada",
      author: "Coordenação",
      when: at(-3, 15, 34),
      changes: [["Solicitação de confirmação", "Não solicitado", "Aguardando"]],
      tag: "Aguardando resposta",
    },
    {
      kind: "change",
      title: "Valor alterado",
      author: "Coordenação",
      when: at(-12, 9, 18),
      changes: [["Valor", firstValue, value]],
    },
    {
      kind: "assign",
      title: "Profissional designado",
      author: "Coordenação",
      when: at(-20, 17, 2),
      changes: [
        ["Profissional de plantão", "—", name],
        ["Situação", "Pendente", shift.situation || "Designado"],
      ],
    },
    {
      kind: "create",
      title: "Plantão criado",
      author: "Pega Plantão",
      when: at(-30, 12, 5),
      /* Coluna da esquerda: quando e onde; da direita: quem, valor e estado.
         Sem profissional de plantão, a linha mostra "Precisa de cobertura". */
      initial: [
        ["Data", new Date(year, month - 1, day).toLocaleDateString("pt-BR")],
        ["Início", shift.start || "19:00"],
        ["Fim", shift.end || "07:00"],
        ["Tipo", shift.type || "Plantão"],
        ["Setor", sector],
        ["Profissional fixo", shift.fixedName || name],
        shift.name ? ["Profissional de plantão", shift.name] : ["Precisa de cobertura", "Sim"],
        ["Valor", firstValue],
        ["Anunciado", "Não"],
        ["Status do pagamento", "Não pago"],
      ],
    },
  ];

  /* Registros gravados ao salvar (mais recentes primeiro) vêm antes dos de
     exemplo. */
  const recorded = (shift.history || []).map((entry) => ({ ...entry, when: new Date(entry.when) }));
  entries.unshift(...recorded);

  const text = (tag, className, content) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  };

  const changeRow = (label, before, after) => {
    const row = document.createElement("div");
    const detail = document.createElement("dd");
    const arrow = text("span", "pp-timeline__arrow", "→");
    arrow.setAttribute("aria-label", "para");
    detail.append(text("s", "pp-timeline__before", before), arrow, text("span", "", after));
    row.append(text("dt", "", label), detail);
    return row;
  };

  document.querySelector("#shift-history-list").replaceChildren(
    ...entries.map((entry) => {
      const item = text("li", `pp-timeline__item pp-timeline__item--${entry.kind}`);
      const dot = text("span", "pp-timeline__dot");
      dot.setAttribute("aria-hidden", "true");
      const card = text("article", "pp-timeline__card");
      const header = text("header", "pp-timeline__header");
      const title = text("h4", "pp-timeline__title", entry.title);
      const time = text("time", "pp-timeline__time");
      time.dateTime = entry.when.toISOString();
      time.textContent = shiftTimeFormat.format(entry.when).replace(",", " às").replace(/:\d{2}$/, "");
      time.title = historyRelative(entry.when);
      header.append(title, time);
      const meta = text("p", "pp-timeline__meta");
      meta.append("por ", text("strong", "", entry.author), ` · ${historyRelative(entry.when)}`);
      if (entry.tag) meta.append(text("span", "pp-timeline__tag", entry.tag));
      card.append(header, meta);

      if (entry.changes && Array.isArray(entry.changes[0])) {
        const list = text("dl", "pp-timeline__changes");
        entry.changes.forEach(([label, before, after]) => list.append(changeRow(label, before, after)));
        card.append(list);
      } else if (entry.changes) {
        /* Registro gravado: alterações agrupadas pela aba do modal. */
        const groups = new Map();
        entry.changes.forEach((change) => {
          if (!groups.has(change.tab)) groups.set(change.tab, []);
          groups.get(change.tab).push(change);
        });
        const wrapper = text("div", "pp-timeline__changes");
        for (const [tab, changes] of groups) {
          wrapper.append(text("h5", "pp-timeline__group", tab));
          const list = document.createElement("dl");
          list.className = "pp-timeline__group-list";
          changes.forEach((change) => list.append(changeRow(change.label, change.before, change.after)));
          wrapper.append(list);
        }
        card.append(wrapper);
        meta.append(text("span", "pp-timeline__count", `${entry.changes.length} ${entry.changes.length === 1 ? "campo" : "campos"}`));
      }
      if (entry.initial) {
        const details = text("details", "pp-timeline__initial");
        details.append(text("summary", "", `Ver dados iniciais (${entry.initial.length})`));
        const list = text("dl", "pp-timeline__grid");
        entry.initial.forEach(([label, valueText]) => {
          const row = document.createElement("div");
          row.append(text("dt", "", label), text("dd", "", valueText));
          list.append(row);
        });
        details.append(list);
        card.append(details);
      }
      item.append(dot, card);
      return item;
    })
  );
}

/* Abre o "Alterar Plantão" para um plantão da página. shift: dados do card
   ({ name, start, end, situation, type?, value?, checkin?, checkout?,
   status?, comment?, paid?, payments?, form? }); place: { sector, key
   (AAAA-MM-DD), ref } identifica o card para shiftModalHooks. */
function openShiftEdit(shift, place, options = {}) {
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
  /* O lugar atual do card vale mais que o salvo no formulário (o plantão
     pode ter sido movido depois, por exemplo na edição em massa). */
  setSelectValue(shiftSector, sector);
  shiftDate.value = key;
  initShiftProfessionalLock(shift.form);

  syncSelects(shiftForm);
  syncPaymentValues();
  editingShift.snapshot = describeShiftForm();
  /* options.section: abre numa aba (ex.: "anunciar", pelo menu do card). */
  selectShiftSection(options.section || shiftRouteSection);
  shiftModal.showModal();
  syncShiftRoute("push");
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
/* ----------------------------------------------------- Apagar plantão */
const deleteShiftModal = document.querySelector("#delete-shift-modal");
let deleteShiftTarget = null;

const shortShiftDate = (key) => (key ? key.split("-").reverse().join("/") : "");

/* Confirma e apaga (shiftModalHooks.remove). fromModal: veio do "Alterar
   Plantão", que fecha junto. */
function openShiftDelete(shift, place, { fromModal = false } = {}) {
  if (!shift || !place) return;
  deleteShiftTarget = { shift, place, fromModal };
  deleteShiftModal.returnValue = "";
  deleteShiftModal.querySelector("[data-delete-shift-who]").textContent = shift.name ? `de ${shift.name}` : "sem profissional (furo)";
  deleteShiftModal.querySelector("[data-delete-shift-when]").textContent =
    `${shortShiftDate(place.key)} · ${shift.start} às ${shift.end} · ${place.sector}`;
  deleteShiftModal.showModal();
}

deleteShiftModal.querySelectorAll("[data-delete-shift-close]").forEach((button) =>
  button.addEventListener("click", () => deleteShiftModal.close())
);
deleteShiftModal.addEventListener("click", (event) => {
  if (event.target === deleteShiftModal) deleteShiftModal.close();
});
deleteShiftModal.addEventListener("close", () => {
  const target = deleteShiftTarget;
  deleteShiftTarget = null;
  if (!target || deleteShiftModal.returnValue !== "apagar") return;
  deleteShiftModal.returnValue = "";
  if (typeof shiftModalHooks.remove !== "function") {
    showToast("Não foi possível apagar o plantão nesta página.", { tone: "error" });
    return;
  }
  if (target.fromModal && shiftModal.open) shiftModal.close();
  shiftModalHooks.remove(target.place);
  showToast(
    target.shift.name
      ? `Plantão de ${target.shift.name} (${shortShiftDate(target.place.key)}) apagado.`
      : `Plantão sem profissional (${shortShiftDate(target.place.key)}) apagado.`
  );
});

shiftModal.querySelector("[data-shift-delete]").addEventListener("click", () => {
  if (!editingShift) return;
  const { shift, sector, key, ref } = editingShift;
  openShiftDelete(shift, { sector, key, ref }, { fromModal: true });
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

/* Abre o "Cancelar agenda" para { name, key, start, end, sector, place? }
   (do "Alterar Plantão" ou do menu do card). */
let cancelTarget = null;
function openCancelSchedule(target) {
  cancelTarget = target;
  const { name, start, end, sector } = target;
  cancelModal.querySelector("[data-cancel-schedule-of]").hidden = !name;
  cancelModal.querySelector("[data-cancel-schedule-name]").textContent = name || "";
  const date = shortShiftDate(target.key);
  cancelModal.querySelector("[data-cancel-schedule-when]").textContent =
    [date, start && end ? `${start} às ${end}` : start || end].filter(Boolean).join(" · ") || "—";
  cancelModal.querySelector("[data-cancel-schedule-place]").textContent =
    [target.place || CANCEL_PLACE, sector].filter(Boolean).join(" – ");
  cancelForm.reset();
  syncSelects(cancelForm);
  showCancelError(false);
  cancelModal.showModal();
  cancelReasonTrigger().focus();
}

shiftModal.querySelector("[data-shift-cancel-schedule]").addEventListener("click", () => {
  openCancelSchedule({
    name: document.querySelector("#shift-professional").value,
    key: shiftDate.value,
    start: document.querySelector("#shift-start-time").value,
    end: document.querySelector("#shift-end-time").value,
    sector: shiftSector.value,
  });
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
  const name = cancelTarget?.name;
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
  showToast(`${event.currentTarget.dataset.shiftPlaceholder} — em construção.`, { tone: "info" });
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
  initShiftProfessionalLock();
  syncSelects(shiftForm);
  selectShiftSection(shiftRouteSection);
  shiftModal.showModal();
  syncShiftRoute("push");
}

/* ------------------------------------------------ rotas do modal (URL)
   Cada modal aberto tem um endereço, para compartilhar ou recarregar:
     /escala/semanal/plantao/2026-12-08/setor-uti-neonatal/2-0[/detalhes]
     /escala/semanal/criar-plantao/2026-12-08/setor-uti-neonatal[/anunciar]
     /escala/busca/plantao/2026-12-04-3
   O começo é a página (/escala/semanal, /escala/mensal…). Abrir o modal
   acrescenta uma entrada no histórico (Voltar fecha o modal); trocar de aba
   só troca o fim do endereço; fechar volta ao endereço da página. Ao abrir
   um endereço desses, a página abre o modal sozinha. O servidor (server.js)
   serve a página para esses caminhos. */
const SHIFT_SECTIONS = ["informacoes", "detalhes", "produtividade", "habilidades", "anunciar", "pagamentos", "trocas", "historico"];
const shiftPageBase = location.pathname.replace(/\.html$/, "").split("/").slice(0, 3).join("/");
let shiftRouteSection = "informacoes";
let shiftRouteSilent = false;
let shiftRoutePushed = false;

const shiftRouteSlug = (text) =>
  String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function sectorFromSlug(slug) {
  return Array.from(shiftSector.options).find((option) => option.value && shiftRouteSlug(option.value) === slug)?.value;
}

function currentShiftSection() {
  return shiftModal.querySelector("[data-shift-section][aria-current='page']")?.dataset.shiftSection || "informacoes";
}

function shiftRoutePath() {
  const section = currentShiftSection();
  const tail = section === "informacoes" ? [] : [section];
  let segments;
  if (shiftModal.dataset.mode === "edit" && editingShift) {
    segments = shiftModalHooks.routeFor?.(editingShift) || [
      "plantao",
      editingShift.key,
      shiftRouteSlug(editingShift.sector),
      String(editingShift.ref).replace(/:/g, "-"),
    ];
  } else {
    segments = ["criar-plantao", shiftDate.value, shiftRouteSlug(shiftSector.value)].filter(Boolean);
  }
  return `${shiftPageBase}/${[...segments, ...tail].map(encodeURIComponent).join("/")}`;
}

function syncShiftRoute(mode) {
  if (shiftRouteSilent || !shiftModal.open) return;
  const path = shiftRoutePath() + location.search;
  if (path === location.pathname + location.search) return;
  if (mode === "push" && !history.state?.ppShiftModal) {
    history.pushState({ ppShiftModal: true }, "", path);
    shiftRoutePushed = true;
  } else {
    history.replaceState({ ...history.state, ppShiftModal: true }, "", path);
  }
}

/* Fechar: volta ao endereço da página (Voltar, se fomos nós que abrimos). */
shiftModal.addEventListener("close", () => {
  if (shiftRouteSilent || !history.state?.ppShiftModal) return;
  if (shiftRoutePushed) {
    shiftRoutePushed = false;
    history.back();
  } else {
    history.replaceState(null, "", shiftPageBase + location.search);
  }
});

function parseShiftRoute() {
  const rest = location.pathname.replace(/\.html$/, "");
  if (!rest.startsWith(`${shiftPageBase}/`)) return null;
  const segments = rest.slice(shiftPageBase.length + 1).split("/").filter(Boolean).map(decodeURIComponent);
  const section = SHIFT_SECTIONS.includes(segments.at(-1)) ? segments.pop() : "informacoes";
  const custom = shiftModalHooks.parseRoute?.(segments);
  if (custom) return { ...custom, section };
  if (segments[0] === "plantao" && segments.length === 4) {
    const sector = sectorFromSlug(segments[2]);
    const place = { sector, key: segments[1], ref: segments[3].replace(/-/g, ":") };
    return sector ? { mode: "edit", place, section } : null;
  }
  if (segments[0] === "criar-plantao") {
    return { mode: "create", key: segments[1], sector: sectorFromSlug(segments[2] || ""), section };
  }
  return null;
}

/* Abre (ou fecha) o modal conforme o endereço atual, sem mexer no histórico. */
function applyShiftRoute() {
  const route = parseShiftRoute();
  shiftRouteSilent = true;
  try {
    if (!route) {
      if (shiftModal.open) shiftModal.close();
      /* Caminho abaixo da página que não é um modal válido: volta à página. */
      if (location.pathname.replace(/\.html$/, "").startsWith(`${shiftPageBase}/`)) {
        history.replaceState(null, "", shiftPageBase + location.search);
        showToast("Plantão não encontrado.", { tone: "error" });
      }
      return;
    }
    shiftRouteSection = route.section;
    if (route.mode === "edit") {
      const place = route.place;
      const shift = shiftModalHooks.findShift(place);
      if (!shift) {
        history.replaceState(null, "", shiftPageBase + location.search);
        showToast("Plantão não encontrado.", { tone: "error" });
        return;
      }
      if (shiftModal.open) shiftModal.close();
      openShiftEdit(shift, place);
    } else {
      if (shiftModal.open) shiftModal.close();
      const today = dateKey(new Date());
      openShiftCreate(/^\d{4}-\d{2}-\d{2}$/.test(route.key || "") ? route.key : today, route.sector || shiftSector.options[0]?.value);
    }
    history.replaceState({ ppShiftModal: true }, "", location.href);
  } finally {
    shiftRouteSilent = false;
    shiftRouteSection = "informacoes";
  }
}

window.addEventListener("popstate", () => {
  shiftRoutePushed = false;
  applyShiftRoute();
});
/* Endereço com modal ao carregar: depois dos scripts da página (dados e
   ganchos prontos). */
window.addEventListener("load", applyShiftRoute);

/* ------------------------------------------- menu do botão direito (card)
   As páginas chamam openShiftMenu(evento, plantão, { sector, key, ref },
   card) no "contextmenu" dos cards. Opções:
   - Anunciar: abre o "Alterar Plantão" na aba Anunciar;
   - Cancelar agenda: só com "Cancelamento de agenda" ativo nas Preferências
     (localStorage "pp-preferencias".cancelamentoAtivo) e com profissional;
   - Apagar plantão: confirma e apaga (shiftModalHooks.remove).
   Teclado: setas/Home/End movem, Enter abre, Esc ou Tab fecham. */
const shiftMenu = document.querySelector("[data-shift-menu]");
const shiftMenuItems = () => [...shiftMenu.querySelectorAll("[role='menuitem']:not([hidden])")];
let shiftMenuTarget = null;

function scheduleCancelEnabled() {
  try {
    return JSON.parse(localStorage.getItem("pp-preferencias") || "{}")?.cancelamentoAtivo === true;
  } catch {
    return false;
  }
}

function closeShiftMenu({ restoreFocus = false } = {}) {
  if (shiftMenu.hidden) return;
  shiftMenu.hidden = true;
  const card = shiftMenuTarget?.card;
  card?.removeAttribute("data-menu-open");
  if (restoreFocus && card?.isConnected) card.focus();
}

function openShiftMenu(event, shift, place, card) {
  if (!shift || !place) return;
  event?.preventDefault();
  shiftMenuTarget = { shift, place, card };
  shiftMenu.querySelector("[data-shift-menu-title]").textContent = shift.name || "Furo (sem profissional)";
  shiftMenu.querySelector("[data-shift-menu-sub]").textContent = `${shortShiftDate(place.key)} · ${shift.start} às ${shift.end}`;
  shiftMenu.querySelector("[data-shift-menu-action='cancelar']").hidden = !scheduleCancelEnabled() || !shift.name;
  /* Já anunciado: "Anunciado (n)", n = grupos marcados no Anunciar (sem o "Todos"). */
  const groups = shift.form?.announce?.length
    ? (shift.form["announce-groups"] || []).filter((value) => value !== "todos").length
    : 0;
  shiftMenu.querySelector("[data-shift-menu-announce]").textContent = groups ? `Anunciado (${groups})` : "Anunciar";

  shiftMenuTarget.card?.setAttribute("data-menu-open", "");
  shiftMenu.hidden = false;
  /* Pelo mouse: no ponteiro. Pelo teclado (tecla Menu / Shift+F10): abaixo do card. */
  const byPointer = event && (event.clientX || event.clientY);
  const rect = card?.getBoundingClientRect();
  let x = byPointer ? event.clientX : rect ? rect.left : 0;
  let y = byPointer ? event.clientY : rect ? rect.bottom + 4 : 0;
  const { width, height } = shiftMenu.getBoundingClientRect();
  x = Math.max(8, Math.min(x, window.innerWidth - width - 8));
  if (y + height > window.innerHeight - 8) y = Math.max(8, (byPointer ? y : rect ? rect.top - 4 : y) - height);
  shiftMenu.style.left = `${x}px`;
  shiftMenu.style.top = `${y}px`;
  shiftMenuItems()[0]?.focus();
}

shiftMenu.addEventListener("click", (event) => {
  const item = event.target.closest("[data-shift-menu-action]");
  if (!item || !shiftMenuTarget) return;
  const { shift, place } = shiftMenuTarget;
  closeShiftMenu();
  if (item.dataset.shiftMenuAction === "anunciar") openShiftEdit(shift, place, { section: "anunciar" });
  else if (item.dataset.shiftMenuAction === "cancelar")
    openCancelSchedule({ name: shift.name, key: place.key, start: shift.start, end: shift.end, sector: place.sector, place: shift.place });
  else if (item.dataset.shiftMenuAction === "apagar") openShiftDelete(shift, place);
});

shiftMenu.addEventListener("keydown", (event) => {
  const items = shiftMenuItems();
  const index = items.indexOf(document.activeElement);
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(index + step + items.length) % items.length]?.focus();
  } else if (event.key === "Home" || event.key === "End") {
    event.preventDefault();
    (event.key === "Home" ? items[0] : items.at(-1))?.focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeShiftMenu({ restoreFocus: true });
  } else if (event.key === "Tab") {
    closeShiftMenu({ restoreFocus: true });
  }
});

document.addEventListener("pointerdown", (event) => {
  if (!shiftMenu.hidden && !shiftMenu.contains(event.target)) closeShiftMenu();
});
/* Outro botão direito fora de um card fecha o menu (o do card reabre). */
document.addEventListener("contextmenu", (event) => {
  if (!shiftMenu.hidden && !shiftMenu.contains(event.target) && !event.defaultPrevented) closeShiftMenu();
});
window.addEventListener("resize", () => closeShiftMenu());
document.addEventListener("scroll", () => closeShiftMenu(), true);
window.addEventListener("blur", () => closeShiftMenu());
