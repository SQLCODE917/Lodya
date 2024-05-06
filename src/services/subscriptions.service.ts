import moment from 'moment';
import {DATE_FORMAT} from "../const";
import {
  findDateRangeIntersection,
  getDateBasedIndex
} from './core/utils';
import {NullDietDay} from '../data';
import {removeRepetitionBetweenDaysRecipes} from './restrictions.service';
import { 
  CombinationsAlgorithmInput,
  DietDay,
  Meal,
  SubscriptionDTO
} from '../types';

export type GetDietDayProps = {
  date: string;
  subscription: {
    startDate: string;
    diet: {
      dietDays: Array<DietDay>;
    }
  }
}

// assumes subscription startDate <= date <= subscription endDate
export const getDietDay = (props: GetDietDayProps) => {
  const {
    date,
    subscription: { 
      startDate, 
      diet: {
        dietDays
      }
    }
  } = props;
  const index = getDateBasedIndex({startDate: startDate, indexDate: date});
  const dietDay = dietDays[index];
  return dietDay;
};

export const getDietDayBefore = (props: GetDietDayProps):DietDay | null => {
  const dateBefore = moment(props.date);
  const subscriptionStartDate = moment(props.subscription.startDate);
  if (dateBefore.diff(subscriptionStartDate, 'days') < 0) {
    return null; 
  } else {
    return getDietDay(props);
  }
};

export type GetCombinationsAlgorithmInputsProps = {
  from: string;
  to: string;
  recipeIdsByMeal: Record<Meal, Array<string>>;
  subscription: SubscriptionDTO;
};

export const getCombinationsAlgorithmInputs = async (props: GetCombinationsAlgorithmInputsProps ): Promise<CombinationsAlgorithmInput> => {

  const { recipeIdsByMeal, subscription } = props;

  /* get the intersection of 2 date ranges:
    props to -> from and subscription start -> end
    assuming that the subscription has at least 1 dietDay intersection
    because that's how `getSubscriptions` picks them
  */
  const { startDate, endDate, diet: { dietDays } } = subscription;
  const intersectingDates:Array<string> = findDateRangeIntersection({
    range1: { start: props.from, end: props.to },
    range2: { start: startDate, end: endDate }
  });

  /* to get recipes, minus those that shouldn't repeat between days,
   we need to the recipes that were made on the day just before our planning from date,
  */
  const dateBefore = moment(intersectingDates[0]).subtract(1, 'day').format(DATE_FORMAT);
  const dietDayBefore:DietDay | null = getDietDayBefore({ date: dateBefore, subscription: {
    startDate,
    diet: {
      dietDays
    }
  }});

  const dietDaysToBePlanned:Record<string, DietDay> = {};
  if (dietDayBefore) {
    dietDaysToBePlanned[dateBefore] = dietDayBefore;
  } else {
    dietDaysToBePlanned[dateBefore] = NullDietDay;
  }

  const combinationsAlgorithmInput:CombinationsAlgorithmInput = {
    intersectingDates: intersectingDates,
    dietDaysByDate: dietDaysToBePlanned,
    recipeIdsByMealByDate: {}
  };

  const dates = [dateBefore, ...intersectingDates];

  /*The loop starts from index 1 instead of 0. This is because the function needs a previous diet day
  */
  for (let i = 1; i < dates.length; i++) {
    const currentDate = dates[i];
    const dietDay = getDietDay({ date: currentDate, subscription: {
      startDate,
      diet: {
        dietDays
      }
    }});

    const previousDate = dates[i - 1];
    const lastDietDay = combinationsAlgorithmInput.dietDaysByDate[previousDate];

    const recipeIdsByMealByDate = await removeRepetitionBetweenDaysRecipes({ lastDietDay, recipeIdsByMeal });
    combinationsAlgorithmInput.dietDaysByDate[currentDate] = dietDay;
    combinationsAlgorithmInput.recipeIdsByMealByDate[currentDate] = recipeIdsByMealByDate;
  }

  return combinationsAlgorithmInput;
};
