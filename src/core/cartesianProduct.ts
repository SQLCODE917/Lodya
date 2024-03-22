type CartesianProduct<T> = typeof cartesianProduct<T>;
type CartesianProductReturn<T> = ReturnType<CartesianProduct<T>>;
type CartesianRecursion<T> = (r:CartesianProductReturn<T>) => CartesianProductReturn<T>;

function bind<T>(x:CartesianProductReturn<T>, f:CartesianRecursion<T>) { return f(x) }

function cartesianProduct<T>(...props:Array<Array<T>>):Array<Array<T>> { 
  const [head, ...tail] = props;
  if(head == null) {
    return [[]]
  } else {
    return bind(cartesianProduct<T>(...tail), (r:CartesianProductReturn<T>) => head.flatMap(v => r.map(c => [v,...c])))
  }
}

export {
	cartesianProduct
}
