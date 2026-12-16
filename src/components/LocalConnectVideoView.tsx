
import React from 'react';
import {
    requireNativeComponent,
    ViewProps,
} from 'react-native';

type Props = ViewProps & {
    streamType: 'local' | 'remote';
};

const NativeVideoView =
    requireNativeComponent<Props>('LocalConnectVideoView');

export default function LocalConnectVideoView(props: Props) {
    return <NativeVideoView {...props} />;
}
