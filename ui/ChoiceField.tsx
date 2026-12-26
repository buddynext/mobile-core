/**
 * ChoiceField: a form question with fixed answers. A few short answers are pills on one line; more
 * (or longer) ones are a row that opens a list, so a form never fills up with lines of pills.
 *
 *   <ChoiceField label="Type" options={types} value={type} onChange={setType} />
 *   <ChoiceField multiple label="Skills" options={skills} value={picked} onChange={setPicked} />
 */
import { Button } from './Button';
import { fitsAsPills } from './choiceFieldModel';
import { ChipRow } from './ChipRow';
import { FormSheet } from './FormSheet';
import { FieldFrame, PickerRow } from './PickerRow';
import { useUiStrings } from './uiStrings';
import { useColors } from '../theme/ThemeProvider';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export interface Choice<V extends string = string> {
  value: V;
  label: string;
}

export type ChoiceFieldProps<V extends string = string> = {
  label: string;
  options: Choice<V>[];
  hint?: string;
  error?: string;
  /** A required single choice cannot be cleared again. */
  required?: boolean;
  /** The question always has an answer (Sort by): no Clear, and no star, because nothing can be missing. */
  alwaysSet?: boolean;
  placeholder?: string;
} & ({ multiple?: false; value: V | null; onChange: (value: V | null) => void } | { multiple: true; value: V[]; onChange: (value: V[]) => void });

export function ChoiceField<V extends string>(props: ChoiceFieldProps<V>) {
  const { label, options, hint, error, required, alwaysSet, placeholder } = props;
  const clearable = !required && !alwaysSet;
  const colors = useColors();
  const strings = useUiStrings();
  const [open, setOpen] = useState(false);
  const picked = props.multiple ? props.value : props.value == null ? [] : [props.value];

  const pills = fitsAsPills(options);
  const tap = (value: V) => {
    if (props.multiple) {
      props.onChange(picked.includes(value) ? picked.filter((v) => v !== value) : [...picked, value]);
    } else {
      props.onChange(value);
      setOpen(false);
    }
  };
  const clear = () => {
    if (props.multiple) {
      props.onChange([]);
    } else {
      props.onChange(null);
      setOpen(false);
    }
  };

  return (
    <FieldFrame label={label} hint={hint} error={error} required={required}>
      {pills ? (
        props.multiple ? (
          <ChipRow multiple options={options} value={props.value} onChange={props.onChange} accessibilityLabel={label} inset={0} />
        ) : (
          <ChipRow options={options} value={props.value} onChange={props.onChange} allowClear={clearable} accessibilityLabel={label} inset={0} />
        )
      ) : (
        <PickerRow
          label={label}
          shown={options.filter((o) => picked.includes(o.value)).map((o) => o.label).join(', ')}
          placeholder={placeholder ?? strings.choose}
          hint={hint}
          error={error}
          icon={<ChevronDown size={18} color={colors.ink3} />}
          onPress={() => setOpen(true)}
        />
      )}
      {pills ? null : (
        <FormSheet
          visible={open}
          onClose={() => setOpen(false)}
          title={label}
          footer={
            props.multiple || (clearable && picked.length > 0) ? (
              <>
                {props.multiple ? <Button label={strings.done} onPress={() => setOpen(false)} block /> : null}
                {clearable && picked.length > 0 ? <Button label={strings.clear} variant="ghost" onPress={clear} block /> : null}
              </>
            ) : undefined
          }
        >
          <View accessibilityRole={props.multiple ? undefined : 'radiogroup'} accessibilityLabel={label}>
            {options.map((option, i) => {
              const on = picked.includes(option.value);
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole={props.multiple ? 'checkbox' : 'radio'}
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={option.label}
                  onPress={() => tap(option.value)}
                  style={[styles.option, { borderTopColor: colors.line }, i === 0 && styles.first]}
                >
                  {/* A box says that more than one can be picked. */}
                  {props.multiple ? (
                    <View style={[styles.box, on ? { borderColor: colors.accent, backgroundColor: colors.accent } : { borderColor: colors.lineStrong }]}>
                      {on ? <Check size={16} color={colors.accentFg} strokeWidth={3} /> : null}
                    </View>
                  ) : null}
                  <Text style={[styles.text, { color: colors.ink }, on && styles.on]}>{option.label}</Text>
                  {on && !props.multiple ? <Check size={20} color={colors.accentInk} strokeWidth={2.5} /> : null}
                </Pressable>
              );
            })}
          </View>
        </FormSheet>
      )}
    </FieldFrame>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  first: { borderTopWidth: 0 },
  text: { flex: 1, fontSize: 16 },
  on: { fontWeight: '600' },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
