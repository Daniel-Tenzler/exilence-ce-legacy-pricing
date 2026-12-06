import { Grid } from '@mui/material';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useStores } from '../../../..';
import { useDivineDisplay } from '../../../../hooks/use-divine-display';
import CheckboxSetting from '../../components/checkbox-setting/CheckboxSetting';
import SliderSetting from '../../components/slider-setting/SliderSetting';

const UiSettings = () => {
  const { settingStore } = useStores();
  const { t } = useTranslation();
  const { useDivines, setUseDivines, availableDivineRate } = useDivineDisplay();
  return (
    <Grid container spacing={5}>
      <Grid item>
        <SliderSetting
          value={settingStore!.uiScale}
          handleChange={(value: number | string | number[]) => settingStore!.setUiScale(value)}
          translationKey={'ui_scale'}
        />
      </Grid>
      <Grid item>
        <CheckboxSetting
          value={useDivines}
          handleChange={setUseDivines}
          translationKey="use_divines"
          inlineLabel
          disabled={!availableDivineRate}
          helperText={
            availableDivineRate
              ? t('label.divine_display_rate', {
                  rate: availableDivineRate.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  }),
                })
              : t('label.divine_rate_unavailable')
          }
        />
      </Grid>
    </Grid>
  );
};

export default observer(UiSettings);
