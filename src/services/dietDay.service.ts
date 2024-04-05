import { DietDay, Meal, MealEnum, Recipe } from '../types';
import { getAllCombinations } from '../core/ncr';
import { cartesianProduct } from '../core/cartesianProduct';
import { entries } from '../core/utils.ts';

export type GetAllDietDayCombinationsProps = {
  dietDay: DietDay,
  recipeIdsByMeal: Record<Meal, Array<string>>
}

export type RecipeIDType = Recipe["id"];

function getAllDietDayCombinations({ dietDay, recipeIdsByMeal }: GetAllDietDayCombinationsProps): Array<DietDay> {

  const allMealCombinations: Partial<Record<Meal, Array<Array<RecipeIDType>>>> = {};

  for (const [, meal] of entries(MealEnum)) {
    const { totalRecipes, recipeIds} = dietDay.meals[meal];
    const numberOfRecipesToFill = totalRecipes - recipeIds.length;
    if (numberOfRecipesToFill > 0) {
      const recipeIdsArray:string[] = recipeIdsByMeal[meal];
      const mealCombinations = getAllCombinations({ array: recipeIdsArray, length: numberOfRecipesToFill}).map(fillerRecipeIds => [...recipeIds, ...fillerRecipeIds]);
      allMealCombinations[meal] = mealCombinations;
    } else {
      allMealCombinations[meal] = [recipeIds];
    }
  }

  /*
  ([...breakfast recipes], ... [...drink recipes]) => [[breakfast recipe, ...drink recipe], ...]
  */
  const allMealValues: Array<Array<Array<RecipeIDType>>> = Object.values(allMealCombinations);

  const allDietDayMealCombinations:Array<Array<Array<RecipeIDType>>> = cartesianProduct(...allMealValues);

  /*
  convert to DietDay's
  */
  const dietDays: Array<DietDay> = allDietDayMealCombinations.map((daysRecipeIDs:Array<Array<RecipeIDType>>) => {
    const dietDayOption = {
      totalRecipes: dietDay.totalRecipes,
      meals: {
        [MealEnum.BREAKFAST]: {
          totalRecipes: dietDay.meals[MealEnum.BREAKFAST].totalRecipes,
          recipeIds: daysRecipeIDs[0]
        },
        [MealEnum.LUNCH]: {
          totalRecipes: dietDay.meals[MealEnum.LUNCH].totalRecipes,
          recipeIds: daysRecipeIDs[1]
        },
        [MealEnum.DINNER]: {
          totalRecipes: dietDay.meals[MealEnum.DINNER].totalRecipes,
          recipeIds: daysRecipeIDs[2]
        },
        [MealEnum.SNACK]: {
          totalRecipes: dietDay.meals[MealEnum.SNACK].totalRecipes,
          recipeIds: daysRecipeIDs[3]
        },
        [MealEnum.DRINK]: {
          totalRecipes: dietDay.meals[MealEnum.DRINK].totalRecipes,
          recipeIds: daysRecipeIDs[4]
        }
      }
    }
    return dietDayOption;
  });
  return dietDays;
}

export {
  getAllDietDayCombinations
}
