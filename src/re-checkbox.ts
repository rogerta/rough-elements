/**
 * Checkboxes are toggleable controls that allows the user to make "Yes" or
 * "No" choices.  Checkboxes may be programmatically set to an indeterminate
 * states to indicate that no choice has been made.
 * @module
 */

import { css, CSSResult, type PropertyValues } from 'lit'
import { customElement, property } from 'lit/decorators.js'

import type { IconElement } from './re-icon.ts'
import './re-icon.ts'
import { ButtonBaseElement } from './internal/re-button-base.ts'
import { fire } from './internal/re-element.ts'

// The default of the `checked` property and of the initial checked state
// captured on first render must always be the same.
const DEFAULT_CHECKED = false

/**
 * Checkboxes are toggleable controls that allows the user to make "Yes" or
 * "No" choices.  Checkboxes may be programmatically set to an indeterminate
 * states to indicate that no choice has been made.
 *
 * The `--border-color` CSS property is used as the default colour of any icons
 * used as prefixes or suffixes.  See the next paragraph on how to override
 * this default behaviour.
 *
 * The checkbox `prefix` slot is used internally to render an icon that
 * represents the yes/no/indeterminate state.  Adding more content to this
 * slot may cause unexpected results.  It's possible to style the icon using
 * CSS like the following:
 * ```
 *  re-checkbox#myid [slot=prefix] {
 *    --color: purple;
 *    transition-property: transform, scale;
 *    transition-duration: 0.75s;
 *  }
 *  re-checkbox#myid[checked] [slot=prefix] {
 *    --color: pink;
 *    transform: rotate(1turn);
 *  }
 * ```
 * `<re-checkbox>` participates in forms just like the stardard HTML
 * `<input type="checkbox"/>`.
 *
 * NOTE: It's important to include "scale" in the `transition-property` list
 * since the checkbox icon is scaled down when the checkbox is clicked.  If
 * scale is not included, the icon will not scale on click.
 *
 * @cssproperty --color - The colour of the checkbox text.
 *    Defaults to `--foreground-color`.
 * @cssproperty --re-input-font-family - The font of the radio button text.
 *    Defaults to `--font-sans-family`.
 * @cssproperty --re-active-scale - The scale factor to resize the checkbox
 *    icon when the control is pressed.  Defaults to 0.8.
 * @cssproperty --hover-shadow-color - The colour of shadow used when the
 *    button is hovered.
 *
 * @event input - Fires when the value has been changed as a direct result of
 *    a user action to checking or uncheck the checkbox.
 * @event change - Fires when the value has been changed and committed by the
 *    user. Unlike the input event, the change event is not necessarily fired
 *    for each alteration to an element's value.
 */
@customElement('re-checkbox')
export class CheckboxElement extends ButtonBaseElement {
  static formAssociated = true

  /**
   * True if the checkbox is "checked" and false otherwise.
   */
  @property({ type: Boolean, reflect: true })
  accessor checked: boolean = DEFAULT_CHECKED

  /**
   * When true the checkbox renders in a way to indicate to the user that
   * no choice has been made.  However this has no effect on the `checked`
   * property, and programmtically the checkbox is always either checked
   * or not.
   */
  @property({ type: Boolean })
  accessor indeterminate = false

  /**
   * If true, the checkbox must be checked before its form can be submitted.
   */
  @property({ type: Boolean })
  accessor required = false

  /**
   * Value to be returned for this checkbox when its form is submitted.  If
   * no value is specified, the default value of "on" is used.  If the checkbox
   * is not checked, no value is submitted.
   */
  @property({})
  accessor value: string | undefined = undefined

  private prefix_?: IconElement

  /** The checked state of the element when it was first rendered. */
  private initialChecked_ = DEFAULT_CHECKED

  static styles: CSSResult[] = [
    ...super.styles,
    css`
      :host {
        padding: 0.25rem 0.5rem;
      }
      /* This does not set the font-weight to bold since that affects the
       * width of the control, which is annoying. */
      :host(:not([disabled]):focus-within) button {
        text-shadow: 0.5px 0 0 currentcolor, -0.5px 0 0 currentcolor;
      }

      :host slot[name=prefix]::slotted(*),
      :host slot[name=suffix]::slotted(*) {
        transition-property: scale;
        transition-duration: 0.2s;
        transition-timing-function: ease;
      }

      :host(:not([disabled]):active) slot[name=prefix]::slotted(*),
      :host(:not([disabled]).is-active) slot[name=prefix]::slotted(*) {
        scale: var(--re-active-scale, 0.8);
      }

      :host([checked]) slot[name=prefix]::slotted(*) {
        --color: var(--primary-color);
      }

      slot[name=suffix]::slotted(*) {
        margin-right: -0.25rem;
      }

      button {
        background-color: transparent;
      }
    `,
  ]

  constructor() {
    super()
    this.fillStyle = 'none'
    this.borderStyle = 'none'
  }

  private validate_() {
    const validity: ValidityStateFlags = {}
    let message: string | undefined
    if (this.required && !this.checked) {
      validity.valueMissing = true
      message = 'Must be checked'
    }
    // The error bubble is anchored to the inner button, and not the host,
    // because the host is not focusable.  The browser uses the anchor as both
    // the target of the bubble and of the focus when interactive validation
    // fails.  As required by the spec, the anchor is within this element's
    // shadow tree, so the encapsulation of the form identity is maintained.
    const anchor = this.renderRoot.querySelector('button')
    this.setValidity(validity, message, anchor ?? undefined)
  }

  override firstUpdated(props: PropertyValues): void {
    super.firstUpdated(props)

    // Capture the initial checked state before it can be changed, so the
    // form reset lifecycle callback can restore it later.
    this.initialChecked_ = this.checked

    // Insert a prefix to the button by adding an icon to the light DOM.
    this.prefix_ = this.ownerDocument.createElement('re-icon')
    if (this.prefix_) {
      this.prefix_.name = 'checkbox-outline-blank'
      this.prefix_.slot = 'prefix'
      this.append(this.prefix_)
    }

    this.renderRoot.addEventListener('click', e => {
      // This click event is canceled and a new one fired below to ensure the
      // proper ordering of click, input, and change events.
      e.preventDefault()
      e.stopPropagation()

      if (this.disabled) {
        return
      }

      // Change the current state of the checkbox for purposes of the click
      // event.  Should processing of that event cause the click to prevent
      // the default aciton, restore the state.
      const oldChecked = this.checked
      const oldInderterminate = this.indeterminate
      this.checked = !this.checked
      this.indeterminate = false

      const pe = e as PointerEvent
      if (fire<number>(this, 'click', {
        bubbles: e.bubbles,
        cancelable: true,
        composed: e.composed,
        detail: pe.detail,
      })) {
        this.updateComplete.then(() => {
          fire(this, 'input', { bubbles: true, composed: true })
          fire(this, 'change', { bubbles: true })
        })
      } else {
        this.checked = oldChecked
        this.indeterminate = oldInderterminate
      }
    })
  }

  protected override updated(props: PropertyValues): void {
    super.updated(props)
    if (this.prefix_) {
      this.prefix_.name = this.indeterminate
        ? 'checkbox-indeterminate'
        : (this.checked ? 'checkbox' : 'checkbox-outline-blank')
    }

    if (props.has('checked')) {
      this.setFormValue(this.checked ? (this.value ?? 'on') : null)
      this.validate_()
    }
  }

  protected override onFormReset_(): void {
    // The updated() method restores the form value when the checked property
    // changes, whether it is checked or unchecked.
    this.checked = this.initialChecked_
  }

  protected override onFormStateRestore_(
    state: FormData | File | string | null,
  ): void {
    // The state saved by the browser for a checkbox is the value submitted
    // when it is checked, or null when it is not checked.  The updated()
    // method restores the form value when the checked property changes.
    this.checked = state === (this.value ?? 'on')
  }
}
