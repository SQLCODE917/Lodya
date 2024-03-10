export type PropsType<T> = {
  array: Array<T>,
  length: number,
  previousArray?: Array<T>
};

function getAllCombinations<T>({array, length, previousArray=[]}: PropsType<T>): Array<Array<T>> {
  if(previousArray.length === length) {
    return [previousArray];
  }
  let combinations:Array<Array<T>> = [];
  for(const [index, value] of array.entries()) {
    const previousArrayCopy = [...previousArray, value];

    combinations = [
      ...combinations,
      ...getAllCombinations({
        array: array.slice(index+1),
        length,
        previousArray: previousArrayCopy
      })
    ]
  }

  return combinations;
}

export {
  getAllCombinations
}
