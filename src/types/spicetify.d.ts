import type * as ReactTypes from 'react';

declare global {
  interface Window {
    __crateDispose?: () => void;
    __crateVersion?: string;
    __crateSource?: 'local' | 'remote';
    showDirectoryPicker?: (options?: any) => Promise<any>;
  }

  namespace React {
    type ReactNode = ReactTypes.ReactNode;
    type Key = ReactTypes.Key;
    type MouseEvent<T = Element> = ReactTypes.MouseEvent<T>;
    type MouseEventHandler<T = Element> = ReactTypes.MouseEventHandler<T>;
    type KeyboardEvent<T = Element> = ReactTypes.KeyboardEvent<T>;
    type ChangeEvent<T = Element> = ReactTypes.ChangeEvent<T>;
    namespace JSX {
      type Element = ReactTypes.JSX.Element;
      type ElementType = ReactTypes.JSX.ElementType;
      interface ElementClass extends ReactTypes.JSX.ElementClass {}
      interface ElementAttributesProperty extends ReactTypes.JSX.ElementAttributesProperty {}
      interface ElementChildrenAttribute extends ReactTypes.JSX.ElementChildrenAttribute {}
      type LibraryManagedAttributes<C, P> = ReactTypes.JSX.LibraryManagedAttributes<C, P>;
      interface IntrinsicAttributes extends ReactTypes.JSX.IntrinsicAttributes {}
      interface IntrinsicClassAttributes<T> extends ReactTypes.JSX.IntrinsicClassAttributes<T> {}
      interface IntrinsicElements extends ReactTypes.JSX.IntrinsicElements {}
    }
  }

  namespace JSX {
    type Element = ReactTypes.JSX.Element;
    type ElementType = ReactTypes.JSX.ElementType;
    interface ElementClass extends ReactTypes.JSX.ElementClass {}
    interface ElementAttributesProperty extends ReactTypes.JSX.ElementAttributesProperty {}
    interface ElementChildrenAttribute extends ReactTypes.JSX.ElementChildrenAttribute {}
    type LibraryManagedAttributes<C, P> = ReactTypes.JSX.LibraryManagedAttributes<C, P>;
    interface IntrinsicAttributes extends ReactTypes.JSX.IntrinsicAttributes {}
    interface IntrinsicClassAttributes<T> extends ReactTypes.JSX.IntrinsicClassAttributes<T> {}
    interface IntrinsicElements extends ReactTypes.JSX.IntrinsicElements {}
  }
}
