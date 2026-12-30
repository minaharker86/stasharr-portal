import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/** The grays of Seerr, which are the `gray` colors of Tailwind 3. */
const gray = {
  0: '#ffffff',
  50: '#f9fafb',
  100: '#f3f4f6',
  200: '#e5e7eb',
  300: '#d1d5db',
  400: '#9ca3af',
  500: '#6b7280',
  600: '#4b5563',
  700: '#374151',
  800: '#1f2937',
  900: '#111827',
  950: '#030712',
};

function filledButton(color: string) {
  return {
    background: `color-mix(in srgb, {${color}.600} 80%, transparent)`,
    hoverBackground: `{${color}.600}`,
    activeBackground: `{${color}.700}`,
    borderColor: `{${color}.500}`,
    hoverBorderColor: `{${color}.500}`,
    activeBorderColor: `{${color}.700}`,
    color: '#ffffff',
    hoverColor: '#ffffff',
    activeColor: '#ffffff',
  };
}

const darkOverlay = { background: '{surface.800}', borderColor: '{surface.700}' };

/** Gives PrimeVue the look of Seerr. `styles.scss` has the same colors for our own parts. */
export const themePreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{indigo.50}',
      100: '{indigo.100}',
      200: '{indigo.200}',
      300: '{indigo.300}',
      400: '{indigo.400}',
      500: '{indigo.500}',
      600: '{indigo.600}',
      700: '{indigo.700}',
      800: '{indigo.800}',
      900: '{indigo.900}',
      950: '{indigo.950}',
    },
    colorScheme: {
      light: {
        surface: gray,
        primary: {
          color: '{primary.600}',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
      },
      dark: {
        surface: gray,
        formField: {
          background: '{surface.700}',
          borderColor: '{surface.500}',
          hoverBorderColor: '{surface.400}',
        },
        content: {
          background: '{surface.800}',
          hoverBackground: '{surface.700}',
        },
        overlay: { select: darkOverlay, popover: darkOverlay, modal: darkOverlay },
        list: { option: { focusBackground: '{surface.700}' } },
        navigation: {
          item: { focusBackground: '{surface.700}', activeBackground: '{surface.700}' },
        },
      },
    },
  },
  components: {
    button: {
      colorScheme: {
        light: {
          root: {
            primary: { ...filledButton('indigo'), background: '{indigo.600}' },
            danger: { ...filledButton('red'), background: '{red.600}' },
          },
        },
        dark: { root: { primary: filledButton('indigo'), danger: filledButton('red') } },
      },
    },
    message: {
      colorScheme: {
        dark: {
          info: {
            background: 'color-mix(in srgb, {indigo.400} 20%, transparent)',
            borderColor: '{indigo.500}',
            color: '{surface.100}',
          },
        },
      },
    },
    toggleswitch: {
      colorScheme: {
        dark: {
          root: {
            background: '{surface.600}',
            hoverBackground: '{surface.500}',
            checkedBackground: '{indigo.500}',
            checkedHoverBackground: '{indigo.400}',
          },
          handle: {
            background: '#ffffff',
            hoverBackground: '#ffffff',
            checkedBackground: '#ffffff',
            checkedHoverBackground: '#ffffff',
          },
        },
      },
    },
  },
});
