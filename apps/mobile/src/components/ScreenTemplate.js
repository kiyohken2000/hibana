import React, { useEffect, useState, useCallback } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, themed } from "../theme";
import LoadingScreen from "./LoadingScreen";
import ErrorScreen from "./ErrorScreen";
import EmptyScreen from "./EmptyScreen";

export default function ScreenTemplate(props) {
  // タブの画面はヘッダーを出さないので、上の安全領域もここで空ける。
  // ヘッダーのある画面（スタックで積んだ画面）は edges から 'top' を外す。
  const { isLoading, isError, isEmpty, edges = ['top', 'right', 'left'], style } = props

  if(isLoading) {
    return <LoadingScreen />
  }

  if(isError) {
    return <ErrorScreen />
  }

  if(isEmpty) {
    return <EmptyScreen />
  }

  return (
    <SafeAreaView
      style={[styles.container, style]}
      edges={edges}
    >
      <View style={styles.main}>
        {props.children}
      </View>
    </SafeAreaView>
  )
}

const styles = themed((colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background
  },
  main: {
    flex: 1,
  }
}))