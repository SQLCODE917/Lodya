import { DietDay } from '../types';
import { getAllDietDayCombinations } from './dietDay.service';
import { dietDay, recipeIdsByMeal, allDietDayCombinationsExpected } from '../data/getAllDietDayCombinations';

describe('getAllDietDayCombinations', () => {
  it('should get all Diet Day options given recipes', () => {
    const allDietDaysActual:Array<DietDay> = getAllDietDayCombinations({ dietDay, recipeIdsByMeal});
    expect(allDietDaysActual).toEqual(allDietDayCombinationsExpected);
  }); 
});
