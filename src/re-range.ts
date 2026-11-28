/**
 * Ranges collect a numeric values from the user that falls within a specific
 * range.
 * @module
 */

import { css, CSSResult, type PropertyValues, type TemplateResult } from 'lit'
import { customElement, property } from 'lit/decorators.js'

import { fire, ReElement } from './internal/re-element.ts'
import { FormControlMixin,
  type FormControlMixinInterface } from './internal/re-form-control-mixin.ts'

export const RangeElementBase:
  & (new(...args: any[]) => FormControlMixinInterface)
  & typeof ReElement = FormControlMixin(ReElement)

// The default of the `value` property and of the initial value captured on
// first render must always be the same.
const DEFAULT_VALUE = 50

/**
 * Ranges collect a numeric values from the user that falls within a specific
 * range.
 *
 * `<re-range>` participates in forms just like the stardard HTML
 * `<input type="range">`.
 *
 * @event input - Fires when the value has been changed as a direct result of
 *    a user action.
 * @event change - Fires when the value has been changed and committed by the
 *    user. Unlike the input event, the change event is not necessarily fired
 *    for each alteration to an element's value.
 *
 * @cssproperty --knob-fraction - Height fraction of the knob diameter
 *    (between 0 and 1). Defaults to 0.66.
 * @cssproperty --re-range-knob-outline-color - Stroke color of the knob circle.
 *    Defaults to `--re-range-knob-color`.
 * @cssproperty --re-range-knob-color - Fill color of the knob circle.
 *    Defaults to `--primary-color`.
 * @cssproperty --re-range-track-color - Stroke color of the track line.
 *    Defaults to `--border-color`.
 * @cssproperty --re-active-scale - The scale factor to resize the knob icon
 *    when the control is pressed.  Defaults to 0.8.
 */
@customElement('re-range')
export class RangeElement extends RangeElementBase {
  static formAssociated = true

  /**
   * The range’s maximum value.
   */
  @property({ type: Number })
  accessor min = 0

  /**
   * The range’s maximum value.
   */
  @property({ type: Number })
  accessor max = 100

  /**
   * Incremental values that are valid.
   */
  @property({ type: Number })
  accessor step = 1

  /**
   * The value of the control. When specified in the HTML, corresponds to the
   * initial value.
   */
  @property({ type: Number })
  accessor value: number = DEFAULT_VALUE

  /**
   * If true the button is disabled and does not respond to user actions.
   */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false

  /** The value of the element when it was first rendered. */
  private initialValue_ = DEFAULT_VALUE

  static styles: CSSResult[] = [
    ...super.styles,
    css`
      :host {
        position: relative;
        display: inline-block;
        border-width: 0;
        box-sizing: content-box;
        width: 10rem;
        height: 24px;
        --knob-fraction: 0.66;
        outline: none;
      }
      :host([disabled]) {
        opacity: 0.5;
      }

      :host(:not([disabled]):focus) #rough .line path {
        stroke-width: 2px;
      }

      #rough .circle {
        stroke: var(--re-range-knob-outline-color, var(--re-range-knob-color));
        fill: var(--re-range-knob-color, var(--primary-color));
      }

      #rough .line {
        stroke: var(--re-range-track-color, var(--border-color));
      }

      /* Button press animation */
      #rough .circle {
        /* The following two properties are used to center the scale transform
         * on the "#rough .circle" element being scaled. */
        transform-box: fill-box;
        transform-origin: center;
        transition: scale 0.2s ease;
      }
      :host(:not([disabled]):active) #rough .circle,
      :host(:not([disabled]).is-active) #rough .circle {
        scale: var(--re-active-scale, 0.8);
      }

      @media (hover: hover) {
        :host(:hover:not([disabled])) {
          text-shadow: 0 0 3px var(--button-text-shadow-color);
          filter: drop-shadow(0px 0px 4px rgb(from var(--hover-shadow-color) R G B / 0.8));
        }
        :host(:hover:active:not([disabled])) {
          text-shadow: 0 0 3px var(--button-text-shadow-color);
          filter: drop-shadow(0px 0px 4px rgb(from var(--hover-shadow-color) R G B / 0.8));
        }
      }
    `,
  ]

  private validate_() {
    const validity: ValidityStateFlags = {}
    let message: string | undefined

    if (this.min >= this.max) {
      validity.customError = true
      message = 'Min must be less than max'
    } else if (!Number.isFinite(this.value)) {
      validity.typeMismatch = true
      message = 'Value is not a number'
    } else if (this.value < this.min) {
      validity.rangeUnderflow = true
      message = 'The value must be greater than or equal to the min'
    } else if (this.value > this.max) {
      validity.rangeOverflow = true
      message = 'The value must be less than or equal to the max'
    } else if (this.value !== this.snap_(this.value)) {
      validity.stepMismatch = true
      message = 'The value must be a multiple of the step'
    }

    this.setValidity(validity, message)
  }

  handleEvent(e: Event): void {
    if (this.disabled) {
      return
    }

    switch (e.type) {
      // @ts-expect-error - no break
      case 'pointerdown': {
        const pe = e as PointerEvent
        this.setPointerCapture(pe.pointerId)
      }
      /* falls through */
      case 'pointermove': {
        const pe = e as PointerEvent
        if (this.hasPointerCapture(pe.pointerId)) {
          const bounds = this.getBoundingClientRect()
          const fraction = pe.offsetX / (bounds.width)
          this.value = this.snap_(fraction * (this.max - this.min) + this.min)
          fire(this, 'input', { bubbles: true, composed: true })
        }
        break
      }
      case 'lostpointercapture': {
        const pe = e as PointerEvent
        const bounds = this.getBoundingClientRect()
        const fraction = pe.offsetX / (bounds.width)
        this.value = this.snap_(fraction * (this.max - this.min) + this.min)
        this.updateComplete.then(() => fire(this, 'change', { bubbles: true }))
        break
      }
      case 'keydown': {
        const ke = e as KeyboardEvent

        switch (ke.key) {
          case 'ArrowDown':
          case 'ArrowLeft':
            // Prevent the default otherwise the page may scroll.
            ke.preventDefault()
            this.value = Math.max(this.value - this.step, this.min)
            break
          case 'ArrowUp':
          case 'ArrowRight':
            // Prevent the default otherwise the page may scroll.
            ke.preventDefault()
            this.value = Math.min(this.value + this.step, this.max)
            break
        }
        break
      }
      case 'keyup': {
        fire(this, 'change', { bubbles: true })
        break
      }
    }
  }

  private snap_(value: number) {
    const diff = value - this.min
    return this.min + Math.round(diff / this.step) * this.step
  }

  override firstUpdated(props: PropertyValues): void {
    super.firstUpdated(props)
    this.addEventListener('pointerdown', this)
    this.addEventListener('pointermove', this)
    this.addEventListener('lostpointercapture', this)
    this.addEventListener('keydown', this)
    this.addEventListener('keyup', this)

    // Capture the initial value before it can be changed, so the form reset
    // lifecycle callback can restore it later.
    this.initialValue_ = this.value

    // Make the element focusable, unless the author already set the `tabindex`
    // attribute explicitly in the HTML.
    if (!this.hasAttribute('tabindex')) {
      this.setAttribute('tabindex', '0')
    }
  }

  protected override onFormReset_(): void {
    this.value = this.initialValue_
  }

  protected override onFormStateRestore_(
    state: FormData | File | string | null,
  ): void {
    const value = Number(state)
    if (Number.isFinite(value)) {
      this.value = value
    }
  }

  // Note: this function always fixes `value` to make it valid.  So in no
  // case will the state be invalid for form purposes.
  override updated(props: PropertyValues): void {
    super.updated(props)

    let revalidate = false
    let requestRoughRender = false

    if (props.has('min') || props.has('max')) {
      revalidate = true
      requestRoughRender = true
    }

    if (props.has('step')) {
      revalidate = true
    }

    if (props.has('value')) {
      this.setFormValue(this.value.toString())
      revalidate = true
      requestRoughRender = true
    }

    if (requestRoughRender) {
      this.requestRoughRender()
    }

    if (revalidate) {
      this.validate_()
    }
  }

  override render(): TemplateResult<1> {
    return super.renderRoughSvg()
  }

  protected override onResized(
    width: number,
    height: number,
    cstyles: CSSStyleDeclaration,
  ): SVGElement[] {
    const roughElements = super.onResized(width, height, cstyles)

    const options = Object.assign({
      stroke: 'inherit',
    }, this.options)

    const half = height / 2
    roughElements.push(this.rough.line(0, half, width, half, options))

    let fraction = Number.parseFloat(
      cstyles.getPropertyValue('--knob-fraction'),
    )
    if (Number.isNaN(fraction)) {
      fraction = 2 / 3
    } else {
      fraction = Math.min(Math.max(fraction, 0), 1)
    }

    const diameter = height * fraction
    let position = (this.value - this.min) / (this.max - this.min) * width
    position = Math.min(Math.max(position, 0), width)
    options.fill = 'inherit'
    options.fillStyle = 'solid'
    roughElements.push(this.rough.circle(position, half, diameter, options))

    return roughElements
  }
}
