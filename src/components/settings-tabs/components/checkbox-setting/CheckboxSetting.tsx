import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  FormLabel,
  Typography,
} from '@mui/material';

import useStyles from './CheckboxSetting.styles';

type CheckboxSettingProps = {
  value: boolean;
  handleChange: (value: boolean) => void;
  translationKey: string;
  helperText?: string;
  helperTextKey?: string;
  labelKey?: string;
  inlineLabel?: boolean;
  disabled?: boolean;
  requiresSnapshot?: boolean;
};

const CheckboxSetting = ({
  value,
  handleChange,
  translationKey,
  helperText,
  helperTextKey,
  labelKey,
  inlineLabel,
  disabled,
  requiresSnapshot,
}: CheckboxSettingProps) => {
  const classes = useStyles();
  const { t } = useTranslation();
  const helperTextId = `${translationKey}-helper-text`;
  return (
    <FormControl component="fieldset">
      {!inlineLabel && (
        <FormLabel component="legend">
          {t(`label.${labelKey || translationKey}`)} {requiresSnapshot ? '*' : ''}
        </FormLabel>
      )}
      <FormGroup className={classes.checkBox}>
        <FormControlLabel
          control={
            <Checkbox
              color="primary"
              checked={value}
              disabled={disabled}
              onChange={() => handleChange(!value)}
              value="low-confidence"
              inputProps={{ 'aria-describedby': helperTextId }}
            />
          }
          label={
            <Typography className={classes.checkBoxValue}>
              {inlineLabel ? t(`label.${translationKey}`) : t(`value.${translationKey}`)}
            </Typography>
          }
        />
      </FormGroup>
      <FormHelperText id={helperTextId} className={classes.helperText}>
        {helperText ?? t(`helper_text.${helperTextKey || translationKey}`)}
      </FormHelperText>
    </FormControl>
  );
};

export default CheckboxSetting;
