import * as rough from '@rough/roughjs'
import { css, CSSResult, html, LitElement, type PropertyValues,
  type TemplateResult } from 'lit'
import { property, query } from 'lit/decorators.js'

import { STYLES } from './re-common.ts'

export type Point = [number, number]
export type RoughCanvas = ReturnType<typeof rough.canvas>
export type RoughSVG = ReturnType<typeof rough.svg>
export type Config = NonNullable<Parameters<typeof rough.generator>[0]>
export type Options = NonNullable<Config['options']>
export type ResolvedOptions = Required<Options>

/**
 * Fires a custom event with the given type and detail.
 *
 * @param target The element firing the event (i.e. the element if the
 *    AT_TARGET bubbling phase).
 * @param type The event's type.
 * @param options `CustomEvent` initialazation options.
 *
 * @return False if the event is cancelable and at least one of the event
 *    handlers which received event called Event.preventDefault(). Otherwise
 *    true.
 */
export function fire<T>(
  target: EventTarget,
  type: string,
  options: CustomEventInit<T> = {},
): boolean {
  return target.dispatchEvent(new CustomEvent(type, options))
}

// The baseclass for all rough elements.
//
// Some useful info that needs to be documented:
//
// --rough-z-index CSS prop sets the ordering of the rough elements.
/**
 * A LitElement whose class guarantees that its static `styles` member is a
 * `CSSResult[]` array.
 *
 * Lit itself only declares `static styles` as the optionally-present and
 * loosely typed `CSSResultGroup`, which can be a single `CSSResult` or a
 * nested array of them.  And Lit leaves `static styles` undefined for
 * classes that declare no styles at all, which is not iterable.  The base
 * classes that the rough element mixins are applied to instead all declare
 * their styles as a plain `CSSResult[]` array, so that a mixin can compose
 * the styles of the class it is applied to by spreading them:
 *
 *   `static styles: CSSResult[] = [...superClass.styles, css\`...\`]`
 *
 * This class makes that house guarantee explicit in the type hierarchy.
 * Deriving from it, instead of from LitElement directly, gives the mixins'
 * generic constraints type-safe access to the static `styles` member, with
 * no casts needed.  TypeScript then rejects any subclass that declares
 * styles in a form that is not an array, and, because static members are
 * inherited in JavaScript, subclasses that declare no styles at all inherit
 * an empty array instead of `undefined`.
 */
export class LitElementWithStylesArray extends LitElement {
  static styles: CSSResult[] = []
}

/**
 * The base class for many rough elements.
 *
 * This class creates and manages the rough rendering of the element using
 * an SVG element.  This SVG element is a child in the rough element's shadow
 * DOM.  Subclasses are expected to overide `onResized()` in order to add rough
 * shapes to this SVG as part of the element's rendering.
 *
 * Any classes that derives directly or indirectly from `ReElement` must
 * remember to call the base class' `firstUpdated()` method or the rough
 * rendering will be incomplete.
 *
 * The `--rough-z-index` CSS property can be used to control where the SVG
 * element containing the rough rendering appears in the rendering order of
 * childen of this element.  By default the SVG element is an absolutely
 * positioned child with a `z-index` of -1.
 *
 * The SVG element is exposed as the "rough" part of the web component.  This
 * may be used for addiional style if needed.
 */
export class ReElement extends LitElementWithStylesArray {
  @query('svg#rough')
  private accessor svg_: SVGSVGElement | null = null

  /**
   * Enables debugging in elements when the string is not undefined and not
   * emtpty.  When enabled, some rough elements will write debgging information
   * to `console.log`.
   */
  @property({})
  accessor enableDebugging: string | undefined = undefined

  private observer_?: ResizeObserver
  private rough_?: RoughSVG
  private options_: Options = { seed: rough.newSeed() }

  protected get svg(): SVGSVGElement | null {
    return this.svg_
  }
  protected get rough(): RoughSVG {
    if (!this.svg_) {
      throw new Error('Missing SVG element for this rough element')
    }
    if (!this.rough_) {
      this.rough_ = rough.svg(this.svg_)
    }
    return this.rough_
  }

  protected get options(): Options {
    return this.options_
  }

  override firstUpdated(_: PropertyValues): void {
    if (!this.svg_) {
      throw new Error('No rough svg')
    }
    if (!this.rough) {
      throw new Error('Error creating roughness')
    }

    this.observer_ = new ResizeObserver(entries => {
      for (const _ of entries) {
        this.requestRoughRender()
      }
    })
    this.observer_.observe(this, { box: 'border-box' })
  }

  protected renderRoughSvg(): TemplateResult<1> {
    return html`
      <!-- The SVG element that contains the rough rendering of this
           element. -->
      <svg xmlns="http://www.w3.org/2000/svg" id="rough" part="rough"></svg>
    `
  }

  /**
   * This method is meant to be overidden by derived classes to render the
   * roughness.  An implementation of this method in a derived class should
   * call the base class' `onResized()` and append any of its own rough
   * primitives to the returned array and return the entire set.
   *
   * ReElement.onResized() sets the CSS properties `re-width` and `re-height`
   * so that derived classes can use these values in CSS calc() expressions
   * as needed.
   *
   * This method is called when the elements is first added to the DOM tree as
   * well as when the element is resized.  Derived classes should use the
   * arguments to render the appropraite roughness.
   *
   * All elements already in the rough SVG element will be removed and replaced
   * with newly returned elements.
   */
  protected onResized(
    width: number,
    height: number,
    _cstyles: CSSStyleDeclaration,
  ): SVGElement[] {
    this.style.setProperty('--re-width', `${width}px`)
    this.style.setProperty('--re-height', `${height}px`)

    return []
  }

  /**
   * Forces the element to immediately re-render its roughness.  The contents
   * of the rough SVG element are replaced.
   */
  protected requestRoughRender(): void {
    if (!this.svg_) {
      throw new Error('No rough svg')
    }

    const { width, height } = this.svg_.getBoundingClientRect()
    const cstyles = getComputedStyle(this)
    const roughElements = this.onResized(width, height, cstyles)
    this.svg_.replaceChildren(...roughElements)
  }

  static styles: CSSResult[] = [
    STYLES,
    css`
      :host {
        /* Make sure that z-index on #rough applies only within component */
        isolation: isolate;

        /* Make sure the browser will not draw any visible border even when
         * the border width is other than zero by setting it to solid transpent.
         * This is done so that the border-width CSS property can be used to
         * control the rough border width.  Without this trick, the computed
         * border width will always be zero regardless how it is specified in
         * CSS. */
        border-color: transparent;
        border-style: solid;

        /* Needed so that the svg's absolute position works. */
        position: relative;

        /* It's important that the element box sizing be border-box so that the
         * rough border is re-drawn when the element's border width changes.
         * Otherwise the resize observer would not get called. */
        box-sizing: border-box;
      }

      /* Normally setting width/height to 100% would make an element cover
       * its parent's content box.  However, for the special case of an
       * absolutely positioned element inside a relatively positioned element,
       * 100% means the padding box.  So the svg element is positioned to cover
       * the padding box of the host element.
       *
       * It's important to set the width and height even though inset is set
       * because svg elements are replaced elements with a predefined size
       * that won't change simply because of the inset.
       *
       * Overflow is made visible so the rough border (SVG sub-elements)
       * will can placed in the host's border box, which is outside the
       * padding box.  By default, the svg is placed underneath the other
       * child elements using z-index. */
      #rough {
        position: absolute;
        width: 100%;
        height: 100%;
        inset: 0;
        overflow: visible;
        z-index: var(--rough-z-index, -1);
      }
    `,
  ]
}
