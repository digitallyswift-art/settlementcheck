// SettlementCheck Standalone Embeddable Calculator Web Component
(function () {
  // Resolve host origin from current script tag to allow cross-origin assets/calls
  const scriptUrl = new URL(document.currentScript ? document.currentScript.src : 'https://settlementcheck.co.uk/widget.js');
  const origin = scriptUrl.origin;

  // Contracts and rates configuration for 2026/27
  const STATUTORY_RATES = {
    weeklyCapGB: 751,
    maxServiceYears: 20,
    redundancyMinMonths: 24, // ERA 1996 s.155
    dismissalMinMonths: 6, // ERA 1996 s.108 as amended by ERA 2025 s.25, from 1 January 2027
    protectiveAwardDays: 180, // TULRCA 1992 s.189(4), GB dismissals from 6 April 2026
  };

  const escapeHtml = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const money = (n) => '£' + Math.round(n).toLocaleString('en-GB');

  const SC_LOGO = `
    <div class="logo-check">
      <svg width="10" height="10" viewBox="0 0 14 14" fill="none">
        <path d="M2 7.5L6 11L12 3.5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <span><span class="logo-settlement">Settlement</span>Check</span>`;

  // Steps 1 to 7 are questions. The rest are screens.
  // By default the calculator shows statutory figures only: no offer, range, verdict or enquiry form.
  // A page has to ask for figures="full" to get those, so a missing or mistyped setting is the safe one.
  const FULL_QUESTIONS = [1, 2, 3, 4, 5, 6, 7];
  const STATUTORY_QUESTIONS = [1, 2, 3, 5, 6];
  const STEP_RESULTS = 8;
  const STEP_ENQUIRY = 9;
  const STEP_SENT = 10;

  const NOTICE_WEEKS_MAP = {
    statutory: 0,
    '1m_or_less': 4,
    '2_3m': 10,
    '4_6m': 20,
    '6plus': 39,
    unsure: 0,
  };

  // Statutory version: contractual notice in whole months, paid at a twelfth of salary each.
  const NOTICE_MONTHS_MAP = { '1m': 1, '2m': 2, '3m': 3, '6m': 6 };

  const REASON_MAP = {
    redundancy_individual: 'redundancy',
    redundancy_collective: 'redundancy_collective',
    performance: 'dismissal',
    constructive: 'dismissal',
    mutual: 'mutual',
    unsure: 'other',
  };

  class SettlementCheckCalculator extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.currentStep = 1;
      this.formData = {
        salary: '',
        age: '',
        yearsNum: '',
        monthsNum: '',
        offer: '',
        noticeOption: null,
        reason: null,
        discrimination: null,
        name: '',
        email: '',
        phone: '',
        consent: false
      };
      this.calculatedResult = null;
      this.firm = null; // { name, demo } once the server confirms the partner-id
      this.interacted = false;
      this.submitting = false;
    }

    static get observedAttributes() {
      return ['theme', 'primary-color', 'partner-id', 'capture-leads', 'logo-url', 'privacy-url', 'figures'];
    }

    connectedCallback() {
      this.renderBaseTemplate();
      this.renderStep();
      this.loadFirm();
    }

    attributeChangedCallback(name) {
      if (this.shadowRoot && this.shadowRoot.innerHTML) {
        if (name === 'figures') {
          // The two versions ask different questions, so start again.
          this.currentStep = 1;
          this.formData.noticeOption = null;
          this.formData.reason = null;
          this.calculatedResult = null;
        }
        this.renderBaseTemplate();
        this.renderStep();
        if (name === 'partner-id') this.loadFirm();
      }
    }

    // The firm's name comes from SettlementCheck, not the page, so nobody can pose as another firm.
    // If this fails the calculator still works. It just shows no enquiry form.
    async loadFirm() {
      const partner = this.partnerId;
      this.firm = null;
      if (partner) {
        try {
          const res = await fetch(`${origin}/api/widget/config/?partner=${encodeURIComponent(partner)}`);
          const data = res.ok ? await res.json() : null;
          if (partner !== this.partnerId) return;
          if (data && data.found) this.firm = { name: data.firm_name, demo: data.demo === true };
          if (!this.statutoryOnly && this.firm && !this.firm.demo && !this.privacyUrl) console.warn('SettlementCheck widget: set privacy-url (https) to show the enquiry form.');
          if (!this.firm) console.warn('SettlementCheck widget: no active firm for this partner-id. The enquiry form is hidden.');
        } catch (err) {
          console.warn('SettlementCheck widget: could not load firm details. The enquiry form is hidden.', err);
        }
      }
      this.renderBrand();
      if (this.currentStep === STEP_RESULTS) this.renderStep();
    }

    renderBrand() {
      const area = this.shadowRoot.getElementById('brand-area');
      if (!area) return;
      if (!this.firm) {
        area.innerHTML = SC_LOGO;
      } else if (this.logoUrl) {
        area.innerHTML = `<img class="firm-logo" src="${escapeHtml(this.logoUrl)}" alt="${escapeHtml(this.firm.name)}">`;
      } else {
        area.innerHTML = `<span>${escapeHtml(this.firm.name)}</span>`;
      }
    }

    get theme() {
      const val = this.getAttribute('theme');
      return val === 'dark' ? 'dark' : 'light';
    }

    get primaryColor() {
      const val = this.getAttribute('primary-color') || '#D9603B';
      return /^#[0-9a-fA-F]{3,8}$|^rgba?\([0-9, .%]+\)$/.test(val.trim()) ? val.trim() : '#D9603B';
    }

    get statutoryOnly() {
      return this.getAttribute('figures') !== 'full';
    }

    get questions() {
      return this.statutoryOnly ? STATUTORY_QUESTIONS : FULL_QUESTIONS;
    }

    get partnerId() {
      return this.getAttribute('partner-id') || '';
    }

    // The enquiry form needs a confirmed firm and a link to its privacy notice (UK GDPR Art 13).
    // The page can also hide it with capture-leads="false". The demo sends nothing, so needs no notice.
    // The statutory version never has one.
    get canEnquire() {
      if (this.statutoryOnly) return false;
      if (!this.firm || this.getAttribute('capture-leads') === 'false') return false;
      return this.firm.demo || Boolean(this.privacyUrl);
    }

    httpsAttribute(name) {
      const val = (this.getAttribute(name) || '').trim();
      return /^https:\/\//i.test(val) ? val : '';
    }

    get logoUrl() {
      return this.httpsAttribute('logo-url');
    }

    get privacyUrl() {
      return this.httpsAttribute('privacy-url');
    }

    renderBaseTemplate() {
      this.shadowRoot.innerHTML = `
        <style>
          :host {
            --primary-color: ${this.primaryColor};
            --bg-color: ${this.theme === 'dark' ? '#0B1F3A' : '#F7F4EE'};
            --card-bg: ${this.theme === 'dark' ? '#142844' : '#FFFFFF'};
            --text-color: ${this.theme === 'dark' ? '#F7F4EE' : '#0B1F3A'};
            --muted-text: ${this.theme === 'dark' ? '#A4B2C6' : '#5B6577'};
            --border-color: ${this.theme === 'dark' ? '#233957' : '#E2DCCE'};
            --shadow: ${this.theme === 'dark' ? '0 10px 30px rgba(0,0,0,0.3)' : '0 10px 30px rgba(11, 31, 58, 0.05)'};
            --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            --font-serif: Georgia, 'Times New Roman', serif;
          }
        </style>
        <link rel="stylesheet" href="${origin}/widget.css">
        <div class="widget-card">
          <div class="widget-header">
            <div class="logo-area" id="brand-area"></div>
            <div class="progress-container" id="header-progress">
              <span id="step-number-text">Question 1 of ${this.questions.length}</span>
              <div class="progress-bar-wrap">
                <div class="progress-bar-fill" id="progress-bar-fill" style="width: 14.3%;"></div>
              </div>
            </div>
          </div>
          <div id="step-content"></div>
          <div class="widget-disclosure">
            Calculator by <a href="https://settlementcheck.co.uk/" target="_blank" rel="nofollow noopener">SettlementCheck</a>. An estimate, not legal advice.
          </div>
        </div>
      `;
      this.renderBrand();
    }

    renderStep() {
      const stepContent = this.shadowRoot.getElementById('step-content');
      if (!stepContent) return;

      const stepNumberText = this.shadowRoot.getElementById('step-number-text');
      const progressBarFill = this.shadowRoot.getElementById('progress-bar-fill');
      const total = this.questions.length;
      const position = this.questions.indexOf(this.currentStep) + 1;

      if (stepNumberText && progressBarFill) {
        if (this.currentStep > 7) {
          stepNumberText.textContent = this.currentStep === STEP_RESULTS ? 'Your figures' : 'Your enquiry';
          progressBarFill.style.width = '100%';
        } else {
          stepNumberText.textContent = `Question ${position} of ${total}`;
          progressBarFill.style.width = `${(position / total) * 100}%`;
        }
      }

      stepContent.innerHTML = '';
      const stepDiv = document.createElement('div');
      stepDiv.className = 'step-container';

      switch (this.currentStep) {
        case 1:
          this.renderStep1(stepDiv);
          break;
        case 2:
          this.renderStep2(stepDiv);
          break;
        case 3:
          this.renderStep3(stepDiv);
          break;
        case 4:
          this.renderStep4(stepDiv);
          break;
        case 5:
          this.renderStep5(stepDiv);
          break;
        case 6:
          this.renderStep6(stepDiv);
          break;
        case 7:
          this.renderStep7(stepDiv);
          break;
        case STEP_RESULTS:
          if (this.statutoryOnly) this.renderStatutoryResults(stepDiv);
          else this.renderResults(stepDiv);
          break;
        case STEP_ENQUIRY:
          this.renderEnquiry(stepDiv);
          break;
        case STEP_SENT:
          this.renderSent(stepDiv);
          break;
      }

      stepContent.appendChild(stepDiv);
      this.setupInputListeners();
      this.focusFirstInput();
    }

    // Only after the visitor has used the widget, so it never pulls the firm's page down on load.
    focusFirstInput() {
      if (!this.interacted) return;
      setTimeout(() => {
        const target = this.shadowRoot.querySelector('.step-container input:not([type="checkbox"])')
          || this.shadowRoot.querySelector('.step-question');
        if (target) target.focus();
      }, 100);
    }

    setupInputListeners() {
      const backBtn = this.shadowRoot.getElementById('btn-back');
      if (backBtn) {
        backBtn.addEventListener('click', () => this.goBack());
      }

      const nextBtn = this.shadowRoot.getElementById('btn-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => this.goNext());
      }

      // Handle salary format on type
      const salaryInput = this.shadowRoot.getElementById('salary-input');
      if (salaryInput) {
        salaryInput.addEventListener('input', (e) => {
          this.formData.salary = e.target.value.replace(/[^0-9]/g, '');
        });
        salaryInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.goNext();
        });
      }

      // Handle age limit
      const ageInput = this.shadowRoot.getElementById('age-input');
      if (ageInput) {
        ageInput.addEventListener('input', (e) => {
          this.formData.age = e.target.value.replace(/[^0-9]/g, '');
        });
        ageInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.goNext();
        });
      }

      // Length of service inputs
      const yearsInput = this.shadowRoot.getElementById('years-input');
      const monthsInput = this.shadowRoot.getElementById('months-input');
      if (yearsInput) {
        yearsInput.addEventListener('input', (e) => {
          this.formData.yearsNum = e.target.value.replace(/[^0-9]/g, '');
        });
        yearsInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && monthsInput) {
            e.preventDefault();
            monthsInput.focus();
          }
        });
      }
      if (monthsInput) {
        monthsInput.addEventListener('input', (e) => {
          this.formData.monthsNum = e.target.value.replace(/[^0-9]/g, '');
        });
        monthsInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.goNext();
        });
      }

      // Offer input
      const offerInput = this.shadowRoot.getElementById('offer-input');
      if (offerInput) {
        offerInput.addEventListener('input', (e) => {
          this.formData.offer = e.target.value.replace(/[^0-9]/g, '');
          const warning = this.shadowRoot.getElementById('offer-warning');
          if (warning) warning.style.display = 'none';
        });
        offerInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.goNext();
        });
      }

      // Enquiry form
      const leadName = this.shadowRoot.getElementById('lead-name');
      const leadEmail = this.shadowRoot.getElementById('lead-email');
      const leadPhone = this.shadowRoot.getElementById('lead-phone');
      const leadConsent = this.shadowRoot.getElementById('lead-consent');

      if (leadName) leadName.addEventListener('input', (e) => this.formData.name = e.target.value);
      if (leadEmail) leadEmail.addEventListener('input', (e) => this.formData.email = e.target.value);
      if (leadPhone) leadPhone.addEventListener('input', (e) => this.formData.phone = e.target.value);
      if (leadConsent) leadConsent.addEventListener('change', (e) => this.formData.consent = e.target.checked);
      [leadName, leadEmail, leadPhone].forEach((el) => {
        if (el) el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.goNext();
        });
      });
    }

    renderStep1(container) {
      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">What is your annual salary?</h2>
        <p class="step-helper">Use your basic salary before tax. Bonus and commission are not included in the statutory calculation.</p>
        <div class="input-group">
          <div class="input-wrapper">
            <span class="input-prefix">£</span>
            <input type="text" id="salary-input" aria-label="Annual salary in pounds" class="form-input" inputmode="numeric" pattern="[0-9]*" placeholder="42,000" value="${this.formData.salary}" />
          </div>
          <span role="alert" class="error-message" id="salary-error">Please enter your salary to continue.</span>
        </div>
        <div class="actions-row">
          <button class="btn-primary" id="btn-next">That is my salary</button>
        </div>
      `;
    }

    renderStep2(container) {
      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">How old are you?</h2>
        <p class="step-helper">UK law applies different redundancy multipliers at ages 22 and 41. Your age directly affects your statutory entitlement.</p>
        <div class="input-group">
          <div class="input-wrapper">
            <input type="text" id="age-input" aria-label="Your age in years" class="form-input" inputmode="numeric" pattern="[0-9]*" placeholder="38" value="${this.formData.age}" />
            <span class="input-suffix">years old</span>
          </div>
          <span role="alert" class="error-message" id="age-error">Please enter an age between 16 and 80 to continue.</span>
        </div>
        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
          <button class="btn-primary" id="btn-next">That is my age</button>
        </div>
      `;
    }

    renderStep3(container) {
      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">How long have you worked there?</h2>
        <p class="step-helper">Only complete years count toward statutory redundancy pay, but months affect other parts of your calculation.</p>
        <div class="double-input-row">
          <div class="input-group">
            <div class="input-wrapper">
              <input type="text" id="years-input" aria-label="Years of service" class="form-input" inputmode="numeric" pattern="[0-9]*" placeholder="6" value="${this.formData.yearsNum}" />
              <span class="input-suffix">years</span>
            </div>
          </div>
          <div class="input-group">
            <div class="input-wrapper">
              <input type="text" id="months-input" aria-label="Extra months of service" class="form-input" inputmode="numeric" pattern="[0-9]*" placeholder="4" value="${this.formData.monthsNum}" />
              <span class="input-suffix">months</span>
            </div>
          </div>
        </div>
        <span role="alert" class="error-message" id="service-error" style="margin-top: -10px; margin-bottom: 15px;">Please check the service duration values.</span>
        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
          <button class="btn-primary" id="btn-next">That is my service length</button>
        </div>
      `;
    }

    renderStep4(container) {
      const showWarning = this.checkSalaryWarning();
      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">What has your employer offered?</h2>
        <p class="step-helper">Enter the total settlement figure. If no offer has been made yet, enter 0 and we will show your calculated figures and an illustrative range.</p>
        <div class="input-group">
          <div class="input-wrapper">
            <span class="input-prefix">£</span>
            <input type="text" id="offer-input" aria-label="Settlement offer in pounds" class="form-input" inputmode="numeric" pattern="[0-9]*" placeholder="18,000" value="${this.formData.offer}" />
          </div>
          <div class="warning-box" id="offer-warning" style="${showWarning ? 'display: block;' : 'display: none;'}">
            Just to confirm: is this the total settlement figure, not a monthly amount?
          </div>
          <span role="alert" class="error-message" id="offer-error">Please enter an offer (use 0 if none).</span>
        </div>
        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
          <button class="btn-primary" id="btn-next">
            ${(!this.formData.offer || parseFloat(this.formData.offer) === 0) ? 'No offer made yet' : 'That is what they have offered'}
          </button>
        </div>
      `;
    }

    checkSalaryWarning() {
      const o = parseFloat(this.formData.offer);
      const s = parseFloat(this.formData.salary);
      if (!isNaN(o) && !isNaN(s) && s > 0 && o > 0) {
        const monthly = s / 12;
        if (Math.abs(o - monthly) / monthly < 0.05) {
          return true;
        }
      }
      return false;
    }

    renderStep5(container) {
      const options = this.statutoryOnly ? [
        { value: 'statutory', label: 'Statutory only (1 week per year of service, max 12)' },
        { value: '1m', label: '1 month' },
        { value: '2m', label: '2 months' },
        { value: '3m', label: '3 months' },
        { value: '6m', label: '6 months' },
        { value: 'unsure', label: 'Another length, or I am not sure' }
      ] : [
        { value: 'statutory', label: 'Statutory only (1 week per year of service, max 12)' },
        { value: '1m_or_less', label: '1 month or less' },
        { value: '2_3m', label: '2 to 3 months' },
        { value: '4_6m', label: '4 to 6 months' },
        { value: '6plus', label: 'More than 6 months' },
        { value: 'unsure', label: 'I am not sure' }
      ];

      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">What does your contract say about notice?</h2>
        <p class="step-helper">Check your written contract. We use your contractual notice or the statutory minimum, whichever is longer.</p>
        <div class="options-list">
          ${options.map(opt => `
            <button class="option-button ${this.formData.noticeOption === opt.value ? 'selected' : ''}" data-value="${opt.value}">
              ${opt.label}
            </button>
          `).join('')}
        </div>
        <span role="alert" class="error-message" id="notice-error" style="margin-bottom: 15px;">Please select an option to continue.</span>
        <div class="actions-row" style="margin-top: 0;">
          <button class="btn-back" id="btn-back">Back</button>
        </div>
      `;

      const buttons = container.querySelectorAll('.option-button');
      buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
          const val = btn.getAttribute('data-value');
          this.formData.noticeOption = val;
          buttons.forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          
          // Auto-advance with short delay
          setTimeout(() => this.goNext(), 300);
        });
      });
    }

    renderStep6(container) {
      const statutory = this.statutoryOnly;
      const options = statutory ? [
        { value: 'redundancy_individual', label: 'Yes' },
        { value: 'mutual', label: 'No' },
        { value: 'unsure', label: 'I am not sure' }
      ] : [
        { value: 'redundancy_individual', label: 'Redundancy' },
        { value: 'redundancy_collective', label: 'Redundancy: part of a group (20 or more people)' },
        { value: 'performance', label: 'Performance or disciplinary process' },
        { value: 'constructive', label: 'Constructive dismissal' },
        { value: 'mutual', label: 'Mutual agreement' },
        { value: 'unsure', label: 'I am not sure' }
      ];

      const isCollective = this.formData.reason === 'redundancy_collective';

      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">${statutory ? 'Is your job ending because of redundancy?' : 'Why is your employment ending?'}</h2>
        <p class="step-helper">${statutory ? 'Statutory redundancy pay only applies if you are made redundant.' : 'This affects which legal entitlements apply to your calculation.'}</p>
        <div class="options-list">
          ${options.map(opt => `
            <button class="option-button ${this.formData.reason === opt.value ? 'selected' : ''}" data-value="${opt.value}">
              ${opt.label}
            </button>
          `).join('')}
        </div>
        <div class="collective-box" id="collective-note" style="${isCollective ? 'display: block;' : 'display: none;'}">
          You may be entitled to a Protective Award of up to 180 days pay if your employer failed to consult properly (90 days if dismissals took effect before 6 April 2026). We will show this in your results.
        </div>
        <span role="alert" class="error-message" id="reason-error" style="margin-bottom: 15px;">Please select an option to continue.</span>
        <div class="actions-row" style="margin-top: 0;">
          <button class="btn-back" id="btn-back">Back</button>
        </div>
      `;

      const buttons = container.querySelectorAll('.option-button');
      buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
          const val = btn.getAttribute('data-value');
          this.formData.reason = val;
          buttons.forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          
          const note = this.shadowRoot.getElementById('collective-note');
          if (val === 'redundancy_collective') {
            if (note) note.style.display = 'block';
          } else {
            if (note) note.style.display = 'none';
          }

          // Auto-advance with short delay
          setTimeout(() => this.goNext(), 300);
        });
      });
    }

    renderStep7(container) {
      const options = [
        { value: 'no', label: 'No' },
        { value: 'not_sure', label: 'Not sure' },
        { value: 'yes', label: 'Yes' }
      ];

      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">Was discrimination involved?</h2>
        <p class="step-helper">Were you treated differently because of age, gender, race, disability, pregnancy, or another protected characteristic?</p>
        <p class="step-helper" style="margin-top: -10px;">If not certain, choose "Not sure". Tribunal compensation for discrimination has no upper limit if a claim succeeds.</p>
        <div class="options-list">
          ${options.map(opt => `
            <button class="option-button ${this.formData.discrimination === opt.value ? 'selected' : ''}" data-value="${opt.value}" style="min-height: 56px;">
              ${opt.label}
            </button>
          `).join('')}
        </div>
        <span role="alert" class="error-message" id="discrimination-error" style="margin-bottom: 15px;">Please select an option to continue.</span>
        <div class="actions-row" style="margin-top: 0;">
          <button class="btn-back" id="btn-back">Back</button>
          <button class="btn-primary" id="btn-next">Show my figures</button>
        </div>
      `;

      const buttons = container.querySelectorAll('.option-button');
      buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
          const val = btn.getAttribute('data-value');
          this.formData.discrimination = val;
          buttons.forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });
    }

    // Results always show in full, with no contact details needed.
    renderResults(container) {
      const r = this.calculatedResult;
      const range = r.typicalHighUncapped
        ? `From ${money(r.typicalLow)}, no upper figure`
        : `${money(r.typicalLow)} to ${money(r.typicalHigh)}`;

      let headline = `Your calculated minimum is ${money(r.minimum)}.`;
      if (r.offer > 0) {
        headline = {
          BELOW_MINIMUM: `Your ${money(r.offer)} offer is ${money(r.minimum - r.offer)} below the calculated minimum.`,
          BELOW_TYPICAL: `Your ${money(r.offer)} offer covers the calculated minimum, but is below the typical range.`,
          WITHIN_RANGE: `Your ${money(r.offer)} offer is within the typical range.`,
          ABOVE_TYPICAL: `Your ${money(r.offer)} offer is above the typical range.`,
        }[r.verdict];
      }

      const isRedundancy = r.reason === 'redundancy' || r.reason === 'redundancy_collective';
      const notes = [];
      if (isRedundancy && r.redundancy === 0) notes.push('Statutory redundancy pay needs two full years of service, so none is included here.');
      if (r.basicAward > 0) notes.push(`The typical range includes a basic award of ${money(r.basicAward)}. This is only payable if an unfair dismissal claim succeeds. It assumes your employment ends on or after 1 January 2027, when six months of service is enough. Before then, you need two years.`);
      if (r.discrimination === 'yes') notes.push('Tribunal compensation for discrimination has no upper limit, so this range has no top figure. Being within it does not show that an offer reflects a discrimination claim. A solicitor can look at that with you.');
      if (r.discrimination === 'not_sure') notes.push('Tribunal compensation for discrimination has no upper limit, so the range could be different if discrimination was involved.');
      if (r.protectiveAwardMax > 0) notes.push(`If your employer did not consult properly on 20 or more redundancies, a tribunal can make a separate protective award. The maximum is about ${money(r.protectiveAwardMax)} on your salary (180 days of pay), or half that if dismissals took effect before 6 April 2026.`);

      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">${headline}</h2>
        <dl class="figures">
          ${r.offer > 0 ? `<div><dt>Your offer</dt><dd>${money(r.offer)}</dd></div>` : ''}
          <div><dt>Typical range</dt><dd>${range}</dd></div>
          <div><dt>Calculated minimum</dt><dd>${money(r.minimum)}</dd></div>
          <div class="sub"><dt>Notice pay (${r.noticeWeeksUsed} ${r.noticeWeeksUsed === 1 ? 'week' : 'weeks'})</dt><dd>${money(r.pilon)}</dd></div>
          ${r.redundancy > 0 ? `<div class="sub"><dt>Statutory redundancy pay</dt><dd>${money(r.redundancy)}</dd></div>` : ''}
        </dl>
        ${notes.map((n) => `<p class="result-note">${n}</p>`).join('')}
        <p class="result-note">These figures are before tax and use 2026/27 rates for England, Scotland, and Wales. They assume your offer includes notice pay and that you qualify for each payment. The typical range is an illustrative formula, not a record of actual settlements.</p>
        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
          ${this.canEnquire ? `<button class="btn-primary" id="btn-next">Discuss these figures&nbsp;→</button>` : ''}
        </div>
      `;
    }

    // Statutory version: sums only. It never comments on an offer or says what to do.
    renderStatutoryResults(container) {
      const r = this.calculatedResult;
      const weeks = `${r.statutoryNoticeWeeks} ${r.statutoryNoticeWeeks === 1 ? 'week' : 'weeks'}`;
      const noticeLabel = r.noticeMonths > 0
        ? `Notice pay (${r.noticeMonths} ${r.noticeMonths === 1 ? 'month' : 'months'}, from your contract)`
        : `Notice pay (${weeks}, statutory minimum)`;
      const redundancyLabel = r.reason === 'unsure' ? 'Statutory redundancy pay, if you are made redundant' : 'Statutory redundancy pay';

      const notes = [];
      if (r.noticeOption === 'unsure') notes.push('We used the statutory minimum notice. Your contract may give you more.');
      if (r.reason === 'mutual') notes.push('Statutory redundancy pay is not included, because you said this is not a redundancy.');
      else if (r.redundancy === 0) notes.push('Statutory redundancy pay needs two full years of service, so none is shown here.');
      else notes.push(`Statutory redundancy pay uses your age, complete years of service (up to ${STATUTORY_RATES.maxServiceYears}), and weekly pay up to a limit of ${money(STATUTORY_RATES.weeklyCapGB)}.`);
      notes.push('Notice pay is shown as if you do not work your notice.');

      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">Your notice and redundancy figures</h2>
        <dl class="figures">
          <div><dt>${noticeLabel}</dt><dd>${money(r.noticePay)}</dd></div>
          ${r.redundancy > 0 ? `<div><dt>${redundancyLabel}</dt><dd>${money(r.redundancy)}</dd></div>` : ''}
          ${r.redundancy > 0 && r.reason !== 'unsure' ? `<div><dt>Total</dt><dd>${money(r.noticePay + r.redundancy)}</dd></div>` : ''}
        </dl>
        ${notes.map((n) => `<p class="result-note">${n}</p>`).join('')}
        <p class="result-note">These estimates are before tax, use 2026/27 rates for England, Scotland, and Wales, and assume you qualify for each payment. They do not cover holiday pay, bonuses, or enhanced redundancy terms, or tell you whether a settlement offer is fair. A solicitor can advise you on that.</p>
        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
        </div>
      `;
    }

    renderEnquiry(container) {
      const firm = escapeHtml(this.firm ? this.firm.name : '');
      container.innerHTML = `
        <h2 class="step-question" tabindex="-1">Send your figures to ${firm}</h2>
        <p class="step-helper">${firm} will receive your calculator answers and the details below. SettlementCheck sends them by email on the firm's behalf. If you have a signing deadline, contact the firm directly as well.</p>

        <div class="input-group">
          <label class="field-label" for="lead-name">Your name</label>
          <div class="input-wrapper">
            <input type="text" id="lead-name" class="form-input" autocomplete="name" maxlength="100" value="${escapeHtml(this.formData.name)}" />
          </div>
          <span role="alert" class="error-message" id="name-error">Please enter your name.</span>
        </div>

        <div class="input-group">
          <label class="field-label" for="lead-email">Personal email</label>
          <div class="input-wrapper">
            <input type="email" id="lead-email" class="form-input" autocomplete="email" maxlength="254" value="${escapeHtml(this.formData.email)}" />
          </div>
          <span role="alert" class="error-message" id="email-error">Please enter a valid email address.</span>
        </div>

        <div class="input-group">
          <label class="field-label" for="lead-phone">Phone (optional)</label>
          <div class="input-wrapper">
            <input type="tel" id="lead-phone" class="form-input" autocomplete="tel" maxlength="30" value="${escapeHtml(this.formData.phone)}" />
          </div>
        </div>

        <label class="checkbox-container">
          <input type="checkbox" id="lead-consent" ${this.formData.consent ? 'checked' : ''} />
          <div class="custom-checkbox">
            <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
              <path d="M1 4L3.5 6.5L9 1" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <span>I agree to ${firm} receiving these details and my calculator answers, including my answer about discrimination, so it can respond to me.${this.privacyUrl ? ` <a href="${escapeHtml(this.privacyUrl)}" target="_blank" rel="noopener">Privacy notice</a>` : ''}</span>
        </label>
        <span role="alert" class="error-message" id="consent-error" style="margin-top: -15px; margin-bottom: 15px;">Please tick the box so we can send your details.</span>
        <span role="alert" class="error-message" id="submit-error">We couldn't send that. Please try again, or contact ${firm} directly.</span>

        <div class="actions-row">
          <button class="btn-back" id="btn-back">Back</button>
          <button class="btn-primary" id="btn-next">Send my enquiry →</button>
        </div>
      `;
    }

    renderSent(container) {
      const demo = Boolean(this.firm && this.firm.demo);
      const firm = escapeHtml(this.firm ? this.firm.name : '');
      container.innerHTML = `
        <div class="success-container">
          <div class="success-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h2 class="step-question success-title" tabindex="-1">${demo ? 'Demo only: nothing was sent' : 'Your enquiry has been sent'}</h2>
          <p class="success-message">${demo
            ? 'This is where visitors are told their enquiry has been emailed to the firm.'
            : `We have emailed your details and figures to ${firm}. If you have a signing deadline, or do not hear back, contact the firm directly.`}</p>
        </div>
      `;
    }

    goBack() {
      if (this.currentStep > 1 && !this.submitting) {
        this.interacted = true;
        const index = this.questions.indexOf(this.currentStep);
        if (index > 0) this.currentStep = this.questions[index - 1];
        else if (this.currentStep === STEP_RESULTS) this.currentStep = this.questions[this.questions.length - 1];
        else this.currentStep--;
        this.renderStep();
      }
    }

    goNext() {
      if (this.submitting || !this.validateStep()) return;
      this.interacted = true;
      if (this.currentStep === STEP_ENQUIRY) {
        this.submitEnquiry();
        return;
      }
      const index = this.questions.indexOf(this.currentStep);
      if (index === this.questions.length - 1) {
        if (this.statutoryOnly) this.runStatutoryCalculations();
        else this.runCalculations();
        this.currentStep = STEP_RESULTS;
      } else if (index >= 0) {
        this.currentStep = this.questions[index + 1];
      } else {
        this.currentStep++;
      }
      this.renderStep();
    }

    validateStep() {
      // Hide all errors first
      const errors = this.shadowRoot.querySelectorAll('.error-message');
      errors.forEach(e => e.classList.remove('visible'));

      if (this.currentStep === 1) {
        const s = parseFloat(this.formData.salary);
        if (!this.formData.salary || isNaN(s) || s <= 0) {
          const err = this.shadowRoot.getElementById('salary-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 2) {
        const a = parseInt(this.formData.age, 10);
        if (!this.formData.age || isNaN(a) || a < 16 || a > 80) {
          const err = this.shadowRoot.getElementById('age-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 3) {
        const y = parseInt(this.formData.yearsNum || '0', 10);
        const m = parseInt(this.formData.monthsNum || '0', 10);
        if (isNaN(y) || isNaN(m) || y < 0 || m < 0 || (y === 0 && m === 0)) {
          const err = this.shadowRoot.getElementById('service-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 4) {
        const o = parseFloat(this.formData.offer);
        if (this.formData.offer === '' || isNaN(o) || o < 0) {
          const err = this.shadowRoot.getElementById('offer-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 5) {
        if (!this.formData.noticeOption) {
          const err = this.shadowRoot.getElementById('notice-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 6) {
        if (!this.formData.reason) {
          const err = this.shadowRoot.getElementById('reason-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === 7) {
        if (!this.formData.discrimination) {
          const err = this.shadowRoot.getElementById('discrimination-error');
          if (err) err.classList.add('visible');
          this.shakeCard();
          return false;
        }
      } else if (this.currentStep === STEP_ENQUIRY) {
        let valid = true;
        
        if (!this.formData.name.trim()) {
          const err = this.shadowRoot.getElementById('name-error');
          if (err) err.classList.add('visible');
          valid = false;
        }
        
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!this.formData.email.trim() || !emailRegex.test(this.formData.email)) {
          const err = this.shadowRoot.getElementById('email-error');
          if (err) err.classList.add('visible');
          valid = false;
        }

        if (!this.formData.consent) {
          const err = this.shadowRoot.getElementById('consent-error');
          if (err) err.classList.add('visible');
          valid = false;
        }

        if (!valid) {
          this.shakeCard();
          return false;
        }
      }

      return true;
    }

    shakeCard() {
      const card = this.shadowRoot.querySelector('.widget-card');
      if (card) {
        card.classList.add('sc-shake');
        card.style.animation = 'shake 0.4s ease-in-out';
        setTimeout(() => {
          card.style.animation = '';
        }, 450);
      }
    }

    // ── Local Calculations Engine (mirrors getVerdict in lib/calculations.ts; test:evals compares the two) ──
    runCalculations() {
      const salary = parseFloat(this.formData.salary);
      const age = parseInt(this.formData.age, 10);
      const y = parseInt(this.formData.yearsNum || '0', 10);
      const m = parseInt(this.formData.monthsNum || '0', 10);
      const offer = parseFloat(this.formData.offer) || 0;
      const totalMonths = y * 12 + m;
      const mappedReason = REASON_MAP[this.formData.reason] || 'other';
      const discrimination = this.formData.discrimination || 'no';
      const noticeWeeks = NOTICE_WEEKS_MAP[this.formData.noticeOption] || 0;
      
      const weeklyCapUsed = STATUTORY_RATES.weeklyCapGB;
      const isCollectiveRedundancy = mappedReason === 'redundancy_collective';
      const isRedundancy = mappedReason === 'redundancy' || isCollectiveRedundancy;

      // 1. Age-weighted weeks' pay: redundancy pay (s.162) and basic award (s.119) share this formula
      const weeklyPay = Math.min(salary / 52, weeklyCapUsed);
      const countedYears = Math.min(Math.floor(totalMonths / 12), STATUTORY_RATES.maxServiceYears);
      let weeksPay = 0;
      for (let i = 0; i < countedYears; i++) {
        // Age at the start of this year: the higher rate needs the whole year (ERA 1996 s.162)
        const ageAtStart = age - i - 1;
        const multiplier = ageAtStart >= 41 ? 1.5 : ageAtStart >= 22 ? 1.0 : 0.5;
        weeksPay += weeklyPay * multiplier;
      }
      weeksPay = Math.round(weeksPay);

      // 2. Each has its own qualifying period. The basic award depends on a successful claim, so it
      //    counts toward the typical range but never the minimum.
      const redundancy = isRedundancy && totalMonths >= STATUTORY_RATES.redundancyMinMonths ? weeksPay : 0;
      const basicAward = mappedReason === 'dismissal' && totalMonths >= STATUTORY_RATES.dismissalMinMonths ? weeksPay : 0;

      // 3. PILON (Notice pay)
      const weeklyPayUncapped = salary / 52;
      const statWeeks = totalMonths < 1 ? 0 : totalMonths < 24 ? 1 : Math.min(Math.floor(totalMonths / 12), 12);
      const weeksUsed = Math.max(statWeeks, noticeWeeks);
      const pilon = Math.round(weeklyPayUncapped * weeksUsed);

      const minimum = redundancy + pilon;
      const protectiveAwardMax = isCollectiveRedundancy
        ? Math.round((salary / 52) * (STATUTORY_RATES.protectiveAwardDays / 7))
        : 0;

      // 4. Typical outcome range
      const monthSalary = salary / 12;
      const typicalLowCalc = minimum + basicAward + monthSalary * 1.5;
      
      const completedYears = Math.floor(totalMonths / 12);
      let typicalHighCalc = salary * 0.5;
      if (completedYears > 15) typicalHighCalc *= 1.25;
      else if (completedYears > 10) typicalHighCalc *= 1.15;
      typicalHighCalc = Math.min(typicalHighCalc, salary * 2);
      typicalHighCalc = Math.max(typicalHighCalc, typicalLowCalc * 1.5);

      // 5. Discrimination
      const typicalHighUncapped = discrimination === 'yes';

      // 6. Verdict
      let verdict;
      if (minimum > 0 && offer < minimum) {
        verdict = 'BELOW_MINIMUM';
      } else if (offer < typicalLowCalc) {
        verdict = 'BELOW_TYPICAL';
      } else if (typicalHighUncapped || offer <= typicalHighCalc) { // no ceiling to be above when uncapped
        verdict = 'WITHIN_RANGE';
      } else {
        verdict = 'ABOVE_TYPICAL';
      }

      this.calculatedResult = {
        verdict,
        minimum: Math.round(minimum),
        typicalLow: Math.round(typicalLowCalc),
        typicalHigh: Math.round(typicalHighCalc),
        typicalHighUncapped,
        discrimination,
        offer,
        reason: mappedReason,
        protectiveAwardMax,
        redundancy,
        basicAward,
        pilon,
        noticeWeeksUsed: weeksUsed,
        salary,
        age,
        totalMonths
      };
    }

    // Statutory version. Shares the redundancy and statutory notice sums above, and keeps nothing else.
    runStatutoryCalculations() {
      const { noticeOption, reason } = this.formData;
      const sums = { formData: { ...this.formData, offer: '0', discrimination: 'no', noticeOption: 'statutory', reason: 'redundancy_individual' } };
      SettlementCheckCalculator.prototype.runCalculations.call(sums);
      const base = sums.calculatedResult;

      // Contract or statutory minimum, whichever is longer (ERA 1996 s.86).
      const months = NOTICE_MONTHS_MAP[noticeOption] || 0;
      const contractPay = Math.round((base.salary / 12) * months);
      const useContract = contractPay > base.pilon;

      this.calculatedResult = {
        redundancy: reason === 'mutual' ? 0 : base.redundancy,
        noticePay: useContract ? contractPay : base.pilon,
        noticeMonths: useContract ? months : 0,
        statutoryNoticeWeeks: base.noticeWeeksUsed,
        noticeOption,
        reason,
      };
    }

    async submitEnquiry() {
      if (this.statutoryOnly) return;

      // The demo never lets details leave the browser.
      if (this.firm && this.firm.demo) {
        this.currentStep = STEP_SENT;
        this.renderStep();
        return;
      }

      const r = this.calculatedResult;
      const nextBtn = this.shadowRoot.getElementById('btn-next');
      this.submitting = true;
      if (nextBtn) {
        nextBtn.disabled = true;
        nextBtn.textContent = 'Sending';
      }

      let sent = false;
      try {
        const response = await fetch(`${origin}/api/widget/enquiry/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            partner_id: this.partnerId,
            name: this.formData.name,
            email: this.formData.email,
            phone: this.formData.phone,
            consent: this.formData.consent === true,
            answers: {
              salary: r.salary,
              age: r.age,
              totalMonths: r.totalMonths,
              offer: r.offer,
              reason: this.formData.reason,
              discrimination: r.discrimination,
            },
            result: {
              verdict: r.verdict,
              minimum: r.minimum,
              typicalLow: r.typicalLow,
              typicalHigh: r.typicalHigh,
              typicalHighUncapped: r.typicalHighUncapped,
            },
          }),
        });
        sent = response.ok;
      } catch (err) {
        console.error('SettlementCheck widget: enquiry not sent.', err);
      }

      this.submitting = false;
      if (sent) {
        this.currentStep = STEP_SENT;
        this.renderStep();
        return;
      }
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.textContent = 'Send my enquiry →';
      }
      const err = this.shadowRoot.getElementById('submit-error');
      if (err) err.classList.add('visible');
    }
  }

  customElements.define('settlement-check-calculator', SettlementCheckCalculator);
})();
