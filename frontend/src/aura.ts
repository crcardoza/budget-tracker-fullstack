import base from '@primeuix/themes/aura/base';
import auraCss from '@primeuix/themes/aura/css';
import button from '@primeuix/themes/aura/button';
import datepicker from '@primeuix/themes/aura/datepicker';
import inputtext from '@primeuix/themes/aura/inputtext';
import ripple from '@primeuix/themes/aura/ripple';
import select from '@primeuix/themes/aura/select';
import tooltip from '@primeuix/themes/aura/tooltip';
import virtualscroller from '@primeuix/themes/aura/virtualscroller';
import autocomplete from '@primeuix/themes/aura/autocomplete';
import chip from '@primeuix/themes/aura/chip';

// Keep Aura's shared tokens and the styles used by the form controls.
export const Aura = { ...base, css: typeof auraCss === 'string' ? auraCss : '', components: {
  button, datepicker, inputtext, ripple, select, tooltip, virtualscroller, autocomplete, chip
}};
